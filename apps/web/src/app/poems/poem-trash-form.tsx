"use client";

import { useActionState } from "react";
import styles from "../journal/journal.module.css";
import { changePoemTrash } from "./actions";
import type { PoemTrashOperation } from "./poem";

const labels = {
  trash: ["Move to Trash", "Moving…"],
  restore: ["Restore poem", "Restoring…"],
  delete: ["Delete permanently", "Deleting…"],
};

export function PoemTrashForm({ ownerId, id, revision, operation }: {
  ownerId: string;
  id: string;
  revision: number;
  operation: PoemTrashOperation;
}) {
  const [message, action, pending] = useActionState(changePoemTrash.bind(null, ownerId, id, revision, operation), null);
  const deleting = operation === "delete";
  const [label, pendingLabel] = labels[operation];

  return (
    <form className={styles.editor} action={action}>
      {deleting && (
        <label className={styles.confirmation}>
          <input type="checkbox" name="confirm" value="yes" required disabled={pending} />
          I understand this poem will be permanently deleted.
        </label>
      )}
      <div className={styles.actions}>
        <button type="submit" className={deleting ? styles.dangerButton : "primary-link"} disabled={pending}>
          {pending ? pendingLabel : label}
        </button>
      </div>
      {message && <p className="form-error" role="alert">{message}</p>}
    </form>
  );
}
