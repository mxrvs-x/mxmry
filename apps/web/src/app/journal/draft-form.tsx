"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { isJournalDate } from "./dates";
import { titleLimit } from "./draft";
import { EntryDetailsFields } from "./entry-details-fields";
import { JournalAttachments } from "./journal-attachments";
import { readRecovery, type RecoveryCopy } from "./recovery";
import { RichJournalEditor } from "./rich-editor";
import { useDraftEditor, type DraftEditorOptions } from "./use-draft-editor";
import styles from "./journal.module.css";

const noSubscription = () => () => {};

type DraftFormOptions = DraftEditorOptions & { tagSuggestions?: string[] };

export function DraftForm({ recoveryId, ...options }: DraftFormOptions & { recoveryId?: string }) {
  const browserReady = useSyncExternalStore(noSubscription, () => true, () => false);
  if (recoveryId && !browserReady) return <p role="status">Opening recovery copy…</p>;
  const stored = recoveryId ? readRecovery(options.ownerId, recoveryId) : null;
  const recovery = stored?.entryId === options.id ? stored : null;
  if (options.completed && !recovery) return null;

  return <DraftEditor {...options} recovery={recovery} ready={browserReady} />;
}

function DraftEditor({
  recovery, ready, tagSuggestions = [], ...options
}: DraftFormOptions & { recovery: RecoveryCopy | null; ready: boolean }) {
  const router = useRouter();
  const { fields, changeFields, pending, failure, conflict, dirty, hasSaved, online, localUnavailable, save } =
    useDraftEditor(options, recovery);
  const [photoPending, setPhotoPending] = useState(false);
  const [filePending, setFilePending] = useState(false);
  const [attachmentChanged, setAttachmentChanged] = useState(false);
  const unavailable = !ready || Boolean(pending) || !online || photoPending || filePending;
  const editable = ready && (pending === null || pending === "auto");
  const validDate = isJournalDate(fields.journal_date);
  const { editingCompleted } = options;
  if (options.completed && !dirty) return null;

  return (
    <form
      method="post"
      className={styles.editor}
      onSubmit={(event) => {
        event.preventDefault();
        if (unavailable) return;
        const submitter = (event.nativeEvent as SubmitEvent).submitter;
        if (submitter?.getAttribute("value") === "copy") void save("copy");
        else if (editingCompleted) {
          if (dirty) void save("edit");
          else if (attachmentChanged) router.replace(`/journal/${options.id}`);
        } else void save(submitter?.getAttribute("value") === "complete" ? "complete" : "manual");
      }}
    >
      <fieldset disabled={!editable} className={styles.fields}>
        <div className={styles.field}>
          <label htmlFor="journal-date">Journal date</label>
          <input
            id="journal-date"
            name="journal_date"
            type="date"
            required
            min="0001-01-01"
            max="9999-12-31"
            value={fields.journal_date}
            onChange={(event) => changeFields({ journal_date: event.target.value })}
          />
        </div>
        <div className={styles.field}>
          <label htmlFor="journal-title">Title (optional)</label>
          <input
            id="journal-title"
            name="title"
            maxLength={titleLimit}
            value={fields.title}
            onChange={(event) => changeFields({ title: event.target.value })}
          />
        </div>
        <RichJournalEditor body={fields.body} document={fields.document} editable={editable}
          onChange={(body, document) => changeFields({ body, document })} />
        <EntryDetailsFields fields={fields} onChange={changeFields} tagSuggestions={tagSuggestions} />
      </fieldset>
      {!options.completed && (["photos", "files"] as const).map((kind) => (
        <JournalAttachments
          key={kind}
          kind={kind}
          entryId={options.id}
          saved={hasSaved}
          editor={{
            disabled: unavailable || conflict || !validDate,
            saveEntry: () => save("attachment"),
            onBusy: kind === "photos" ? setPhotoPending : setFilePending,
            onSaved: () => setAttachmentChanged(true),
          }}
        />
      ))}
      <div className={styles.actions}>
        {conflict ? (
          <button className="primary-link" value="copy" disabled={unavailable}>Save as new draft</button>
        ) : editingCompleted ? (
          <button className="primary-link" disabled={unavailable || (!dirty && !attachmentChanged)}>Save changes</button>
        ) : (
          <>
            <button className={styles.secondaryButton} disabled={unavailable}>Save draft</button>
            <button className="primary-link" value="complete" disabled={unavailable}>Mark complete</button>
          </>
        )}
        {pending && <p role="status">Saving…</p>}
        {!editingCompleted && !pending && !dirty && hasSaved && !failure && <p role="status">Draft saved.</p>}
        {!pending && dirty && !failure && online && validDate && (
          <p role="status">{editingCompleted ? "Unsaved changes" : "Waiting to autosave…"}</p>
        )}
        {!pending && dirty && online && !validDate && <p role="status">Choose a valid date to save.</p>}
        {!pending && dirty && (!online || failure) && !localUnavailable && <p role="status">Recovery copy saved on this browser.</p>}
      </div>
      {failure && <p className="form-error" role="alert">{failure.message}</p>}
      {hasSaved && !options.completed && (
        <nav className={styles.actions} aria-label="Entry tools">
          <Link href={`/journal/${options.id}/history`} prefetch={false}>History</Link>
          {!editingCompleted && <Link href={`/journal/${options.id}/archive`} prefetch={false}>Archive entry</Link>}
          {!editingCompleted && <Link href={`/journal/${options.id}/trash`} prefetch={false}>Move to Trash</Link>}
        </nav>
      )}
      {localUnavailable && <p className="form-error" role="alert">Browser recovery is unavailable. Keep this tab open until the draft saves.</p>}
      {conflict && !options.completed && (
        <Link href={`/journal/${options.id}`} target="_blank" rel="noopener">Open latest entry in a new tab</Link>
      )}
    </form>
  );
}
