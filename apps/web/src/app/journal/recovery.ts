import { isEntryId, type DraftFields } from "./draft";
import { readJournalDocument } from "./document";
import { isJournalMood, readJournalTags } from "./organization";

export type RecoveryCopy = {
  copyId: string;
  entryId: string;
  revision: number | null;
  editingCompleted?: boolean;
  fields: DraftFields;
  updatedAt: number;
};

export type RecoverySummary = Pick<RecoveryCopy, "copyId" | "entryId" | "revision" | "updatedAt" | "editingCompleted"> &
  Pick<DraftFields, "journal_date" | "title">;

const storageEvent = "mxmry:journal-recovery";
const ownerKey = (ownerId: string) => `mxmry:journal:v1:${ownerId}:`;

function parseCopy(value: string | null): RecoveryCopy | null {
  try {
    const copy = value ? JSON.parse(value) : null;
    if (
      typeof copy?.copyId === "string" && isEntryId(copy.copyId) &&
      typeof copy.entryId === "string" && isEntryId(copy.entryId) &&
      (copy.revision === null || (Number.isSafeInteger(copy.revision) && copy.revision > 0)) &&
      typeof copy.fields?.journal_date === "string" &&
      typeof copy.fields.title === "string" &&
      typeof copy.fields.body === "string" &&
      Number.isFinite(copy.updatedAt)
    ) return copy;
  } catch {
    // An unreadable copy should not prevent starting a new entry.
  }
  return null;
}

export function readRecovery(ownerId: string, copyId: string) {
  try {
    const copy = parseCopy(localStorage.getItem(ownerKey(ownerId) + copyId));
    if (!copy) return null;
    const { fields } = copy;
    if (fields.document) fields.document = readJournalDocument(fields.document);
    if (fields.mood !== null && !isJournalMood(fields.mood)) delete fields.mood;
    const tags = readJournalTags(fields.tags);
    if (tags) fields.tags = tags;
    else delete fields.tags;
    if (typeof fields.favorite !== "boolean") delete fields.favorite;
    return copy;
  } catch {
    return null;
  }
}

export function storeRecovery(ownerId: string, copy: RecoveryCopy) {
  try {
    localStorage.setItem(ownerKey(ownerId) + copy.copyId, JSON.stringify(copy));
    window.dispatchEvent(new Event(storageEvent));
    return true;
  } catch {
    return false;
  }
}

export function removeRecovery(ownerId: string, copyId: string) {
  try {
    localStorage.removeItem(ownerKey(ownerId) + copyId);
    window.dispatchEvent(new Event(storageEvent));
  } catch {
    // The saved entry is still available when browser storage is disabled.
  }
}

export function removeEntryRecovery(ownerId: string, entryId: string) {
  try {
    const prefix = ownerKey(ownerId);
    for (let index = localStorage.length - 1; index >= 0; index--) {
      const key = localStorage.key(index);
      if (key?.startsWith(prefix) && parseCopy(localStorage.getItem(key))?.entryId === entryId) {
        localStorage.removeItem(key);
      }
    }
    window.dispatchEvent(new Event(storageEvent));
  } catch {
    // The server deletion is already recorded if browser storage is unavailable.
  }
}

export function recoverySnapshot(ownerId: string, excludeEntryId?: string) {
  try {
    const prefix = ownerKey(ownerId);
    const copies: RecoverySummary[] = [];
    for (let index = 0; index < localStorage.length; index++) {
      const key = localStorage.key(index);
      if (!key?.startsWith(prefix)) continue;
      const copy = parseCopy(localStorage.getItem(key));
      if (copy && copy.entryId !== excludeEntryId) {
        const { copyId, entryId, revision, updatedAt, editingCompleted, fields } = copy;
        copies.push({ copyId, entryId, revision, updatedAt, editingCompleted, journal_date: fields.journal_date, title: fields.title });
      }
    }
    return JSON.stringify(copies.sort((a, b) => b.updatedAt - a.updatedAt || a.copyId.localeCompare(b.copyId)));
  } catch {
    return "[]";
  }
}

export function watchRecovery(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(storageEvent, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(storageEvent, onChange);
  };
}

export function recoveryEntryLink(copy: RecoverySummary) {
  return copy.revision === null
    ? `/journal/new?draft=${copy.entryId}&recover=${copy.copyId}`
    : `/journal/${copy.entryId}${copy.editingCompleted === true ? "/edit" : ""}?recover=${copy.copyId}`;
}
