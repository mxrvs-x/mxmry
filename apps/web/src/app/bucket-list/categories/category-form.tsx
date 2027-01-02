"use client";

import { useActionState, useId, useState } from "react";
import styles from "../../journal/journal.module.css";
import { saveBucketCategory } from "../actions";
import { bucketCategoryLimit, type BucketTarget } from "../item";

export function CategoryForm({ target, initialName = "" }: { target: BucketTarget; initialName?: string }) {
  const inputId = useId();
  const [name, setName] = useState(initialName);
  const [error, action, pending] = useActionState(saveBucketCategory.bind(null, target), null);
  const creating = target.revision === null;
  return (
    <form action={action} className={styles.editor} aria-busy={pending}>
      <fieldset disabled={pending} className={styles.fields}>
        <div className={styles.field}>
          <label htmlFor={inputId}>{creating ? "New category name" : `Rename ${initialName}`}</label>
          <input id={inputId} name="name" maxLength={bucketCategoryLimit} value={name} required
            onChange={(event) => setName(event.target.value)} />
        </div>
      </fieldset>
      <div className={styles.actions}>
        <button type="submit" className={creating ? "primary-link" : styles.secondaryButton}
          disabled={pending || (!creating && name.trim() === initialName)}>
          {pending ? "Saving…" : creating ? "Add category" : "Save name"}
        </button>
      </div>
      {error && <p role="alert" className="form-error">{error}</p>}
    </form>
  );
}
