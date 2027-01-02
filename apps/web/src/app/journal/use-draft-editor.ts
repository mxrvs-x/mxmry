"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { saveJournalEntry } from "./actions";
import { isJournalDate } from "./dates";
import { sameDraftFields, type DraftFields, type DraftSaveResult } from "./draft";
import { removeEntryRecovery, removeRecovery, storeRecovery, type RecoveryCopy } from "./recovery";

const autosaveDelay = 1200;
type SaveMode = "auto" | "manual" | "complete" | "copy" | "edit" | "attachment";

export type DraftEditorOptions = {
  ownerId: string;
  id: string;
  writerId: string;
  revision: number | null;
  initialFields: DraftFields;
  completed?: boolean;
  editingCompleted?: boolean;
};

function watchOnline(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

function updateEditorUrl(id: string, copyId?: string) {
  const url = new URL(window.location.href);
  if (url.pathname === "/journal/new") url.searchParams.set("draft", id);
  if (copyId) url.searchParams.set("recover", copyId);
  else url.searchParams.delete("recover");
  if (url.href !== window.location.href) window.history.replaceState(null, "", url);
}

export function useDraftEditor(options: DraftEditorOptions, recovery: RecoveryCopy | null) {
  const { ownerId, id, writerId, revision, initialFields, completed, editingCompleted } = options;
  const router = useRouter();
  const recoveredFields = useMemo(() => recovery ? { ...initialFields, ...recovery.fields } : null, [initialFields, recovery]);
  const [fields, setFields] = useState(recoveredFields ?? initialFields);
  const [baseFields, setBaseFields] = useState(initialFields);
  const [hasSaved, setHasSaved] = useState(revision !== null);
  const [pending, setPending] = useState<SaveMode | null>(null);
  const [failure, setFailure] = useState<Extract<DraftSaveResult, { message: string }> | null>(() => {
    if (recovery && recoveredFields && !sameDraftFields(recoveredFields, initialFields) &&
      (completed || recovery.revision !== revision)) {
      return { type: "conflict", message: "The saved entry changed while these edits were unsynced." };
    }
    return null;
  });
  const [localUnavailable, setLocalUnavailable] = useState(false);
  const online = useSyncExternalStore(watchOnline, () => navigator.onLine, () => true);
  const currentFields = useRef(fields);
  const currentRevision = useRef(recovery && recoveredFields && !sameDraftFields(recoveredFields, initialFields)
    ? recovery.revision : revision);
  const active = useRef(false);
  const saving = useRef(false);
  const dirty = !sameDraftFields(fields, baseFields);
  const conflict = failure?.type === "conflict";
  const recoveryId = recovery?.copyId;

  useEffect(() => {
    active.current = true;
    const retryWhenOnline = () => setFailure((previous) => previous?.type === "error" ? null : previous);
    window.addEventListener("online", retryWhenOnline);
    return () => {
      active.current = false;
      window.removeEventListener("online", retryWhenOnline);
    };
  }, []);

  useEffect(() => {
    if (recoveryId && revision !== null && recoveredFields && sameDraftFields(recoveredFields, initialFields)) {
      removeRecovery(ownerId, recoveryId);
      updateEditorUrl(id);
    }
  }, [id, initialFields, ownerId, recoveredFields, recoveryId, revision]);

  const keepLocal = useCallback((values: DraftFields) => {
    const stored = storeRecovery(ownerId, {
      copyId: writerId,
      entryId: id,
      revision: currentRevision.current,
      editingCompleted,
      fields: values,
      updatedAt: Date.now(),
    });
    if (active.current) {
      setLocalUnavailable(!stored);
      if (stored) updateEditorUrl(id, writerId);
    }
  }, [editingCompleted, id, ownerId, writerId]);

  function changeFields(changes: Partial<DraftFields>) {
    const updated = { ...currentFields.current, ...changes };
    currentFields.current = updated;
    setFields(updated);
    if (!conflict) setFailure(null);

    if (saving.current || !sameDraftFields(updated, baseFields)) {
      keepLocal(updated);
    } else {
      removeRecovery(ownerId, writerId);
      setLocalUnavailable(false);
      updateEditorUrl(id, recoveryId);
    }
  }

  const save = useCallback(async (mode: SaveMode) => {
    if (mode === "attachment" && currentRevision.current !== null && !conflict) return true;
    if (saving.current || !navigator.onLine || (conflict && mode !== "copy")) return;
    const submitted = currentFields.current;
    if ((mode === "auto" && !dirty) || !isJournalDate(submitted.journal_date)) return;
    const targetId = mode === "copy" ? writerId : id;
    const expected = mode === "copy" ? null : currentRevision.current;
    saving.current = true;
    setPending(mode);
    if (!conflict) setFailure(null);

    let navigating = false;
    try {
      // Recovered content already has a browser copy. Other edits are stored on input.
      const saveMode = mode === "manual" || mode === "copy" || mode === "attachment" ? "save" : mode;
      const result = await saveJournalEntry(ownerId, targetId, expected, submitted, saveMode);
      if (result.type === "deleted") {
        removeEntryRecovery(ownerId, targetId);
        if (active.current) {
          navigating = true;
          router.replace(`/journal/trash?deleted=${targetId}`);
        }
        return;
      }
      if (result.type !== "saved") {
        if (active.current) setFailure(conflict ? { ...result, type: "conflict" } : result);
        return;
      }

      const newer = !sameDraftFields(currentFields.current, submitted);
      currentRevision.current = result.revision;
      if (newer) keepLocal(currentFields.current);
      else removeRecovery(ownerId, writerId);
      if (recoveryId) removeRecovery(ownerId, recoveryId);
      if (!active.current) return;

      setBaseFields(submitted);
      setHasSaved(true);
      if (mode === "complete" || mode === "copy" || mode === "edit" ||
        (mode === "manual" && window.location.pathname === "/journal/new")) {
        navigating = true;
        router.replace(mode === "complete" ? `/journal/${targetId}?completed=1` : `/journal/${targetId}`);
      } else if (!newer) {
        setLocalUnavailable(false);
        updateEditorUrl(id);
      }
      return true;
    } catch {
      if (active.current) {
        setFailure({
          type: conflict ? "conflict" : "error",
          message: "The save didn’t reach the server. Try again when you’re connected.",
        });
      }
    } finally {
      saving.current = false;
      if (active.current && !navigating) setPending(null);
    }
  }, [conflict, dirty, id, keepLocal, ownerId, recoveryId, router, writerId]);

  useEffect(() => {
    if (editingCompleted || !dirty || pending || failure || !online || !isJournalDate(fields.journal_date)) return;
    const timer = window.setTimeout(() => void save("auto"), autosaveDelay);
    return () => window.clearTimeout(timer);
  }, [dirty, editingCompleted, failure, fields, online, pending, save]);

  return { fields, changeFields, pending, failure, conflict, dirty, hasSaved, online, localUnavailable, save };
}
