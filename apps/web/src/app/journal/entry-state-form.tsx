"use client";

import { useActionState } from "react";
import styles from "./journal.module.css";
import { changeJournalState, permanentlyDeleteJournalEntry, type JournalStateAction } from "./entry-state-actions";

type EntryTarget = {
  ownerId: string;
  id: string;
  revision: number;
};

const labels: Record<JournalStateAction, [string, string]> = {
  trash: ["Move to Trash", "Moving…"],
  restore: ["Restore entry", "Restoring…"],
  archive: ["Archive entry", "Archiving…"],
  unarchive: ["Unarchive entry", "Unarchiving…"],
};

export function EntryStateForm({ ownerId, id, revision, operation, label }: EntryTarget & {
  operation: JournalStateAction;
  label?: string;
}) {
  const [message, action, pending] = useActionState(changeJournalState.bind(null, ownerId, id, revision, operation), null);
  const [defaultLabel, pendingLabel] = labels[operation];

  return (
    <form action={action}>
      <div className={styles.actions}>
        <button className="primary-link" disabled={pending}>{pending ? pendingLabel : label ?? defaultLabel}</button>
      </div>
      {message && <p className="form-error" role="alert">{message}</p>}
    </form>
  );
}

export function PermanentDeletionForm({ ownerId, id, revision }: EntryTarget) {
  const [message, action, pending] = useActionState(permanentlyDeleteJournalEntry.bind(null, ownerId, id, revision), null);

  return (
    <form className={styles.editor} action={action}>
      <label className={styles.confirmation}>
        <input name="confirm" type="checkbox" value="yes" required disabled={pending} />
        I understand this entry, its attachments, and its revision history will be permanently deleted.
      </label>
      <div className={styles.actions}>
        <button className={styles.dangerButton} disabled={pending}>
          {pending ? "Deleting…" : "Delete permanently"}
        </button>
      </div>
      {message && <p className="form-error" role="alert">{message}</p>}
    </form>
  );
}
