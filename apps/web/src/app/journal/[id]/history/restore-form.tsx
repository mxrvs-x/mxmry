"use client";

import { useActionState } from "react";
import { restoreJournalVersion } from "./actions";
import journalStyles from "../../journal.module.css";

export function RestoreForm({ ownerId, id, version, expected, completed }: {
  ownerId: string;
  id: string;
  version: number;
  expected: number;
  completed: boolean;
}) {
  const [error, action, pending] = useActionState(restoreJournalVersion.bind(null, ownerId, id, version, expected), null);

  return (
    <form action={action}>
      <div className={journalStyles.actions}>
        <button className="primary-link" disabled={pending}>
          {pending ? "Restoring…" : completed ? "Restore as completed" : "Restore as draft"}
        </button>
        <p>The current entry will be kept in history.</p>
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
    </form>
  );
}
