"use client";

import { useActionState, useState } from "react";
import styles from "../journal/journal.module.css";
import { saveBucketItem } from "./actions";
import bucketStyles from "./bucket-list.module.css";
import {
  bucketPriorities, bucketStatuses, bucketTitleLimit, isBucketPriority, isBucketStatus,
  type BucketCategory, type BucketItemFields, type BucketTarget,
} from "./item";

export function BucketItemForm({ target, initialFields, categories }: {
  target: BucketTarget;
  initialFields: BucketItemFields;
  categories: BucketCategory[];
}) {
  const [values, setValues] = useState(initialFields);
  const [error, action, pending] = useActionState(saveBucketItem.bind(null, target), null);
  const completed = values.status === "completed";

  return (
    <form action={action} className={`${styles.editor} ${bucketStyles.itemForm}`} aria-busy={pending}>
      <fieldset className={styles.fields} disabled={pending}>
        <div className={styles.field}>
          <label htmlFor="bucket-title">Title</label>
          <input id="bucket-title" name="title" maxLength={bucketTitleLimit} required value={values.title}
            onChange={(event) => setValues({ ...values, title: event.target.value })} />
        </div>
        <div className={bucketStyles.fieldGrid}>
          <div className={styles.field}>
            <label htmlFor="bucket-category">Category</label>
            <select id="bucket-category" name="category_id" value={values.category_id}
              onChange={(event) => setValues({ ...values, category_id: event.target.value })}>
              <option value="">No category</option>
              {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
            </select>
          </div>
          <div className={styles.field}>
            <label htmlFor="bucket-priority">Priority</label>
            <select id="bucket-priority" name="priority" value={values.priority} onChange={(event) => {
              const priority = event.target.value;
              if (isBucketPriority(priority)) setValues({ ...values, priority });
            }}>
              {Object.entries(bucketPriorities).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </div>
          <div className={styles.field}>
            <label htmlFor="bucket-status">Status</label>
            <select id="bucket-status" name="status" value={values.status} onChange={(event) => {
              const status = event.target.value;
              if (isBucketStatus(status)) setValues({ ...values, status });
            }}>
              {Object.entries(bucketStatuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </div>
          {completed ? (
            <div className={styles.field}>
              <label htmlFor="bucket-completion">Completion date</label>
              <input id="bucket-completion" name="completion_date" type="date" min="0001-01-01" max="9999-12-31" required
                value={values.completion_date} onChange={(event) => setValues({ ...values, completion_date: event.target.value })} />
            </div>
          ) : <input type="hidden" name="completion_date" value={initialFields.completion_date} />}
          <div className={styles.field}>
            <label htmlFor="bucket-added">Date added</label>
            <input id="bucket-added" name="date_added" type="date" min="0001-01-01" max="9999-12-31" required
              value={values.date_added} onChange={(event) => setValues({ ...values, date_added: event.target.value })} />
          </div>
          <div className={styles.field}>
            <label htmlFor="bucket-target">Target date (optional)</label>
            <input id="bucket-target" name="target_date" type="date" min="0001-01-01" max="9999-12-31"
              value={values.target_date} onChange={(event) => setValues({ ...values, target_date: event.target.value })} />
          </div>
        </div>
        <div className={styles.field}>
          <label htmlFor="bucket-description">Description (optional)</label>
          <textarea id="bucket-description" name="description" rows={3} value={values.description}
            onChange={(event) => setValues({ ...values, description: event.target.value })} />
        </div>
        <div className={styles.field}>
          <label htmlFor="bucket-motivation">Motivation (optional)</label>
          <textarea id="bucket-motivation" name="motivation" rows={3} value={values.motivation}
            onChange={(event) => setValues({ ...values, motivation: event.target.value })} />
        </div>
        <div className={styles.field}>
          <label htmlFor="bucket-notes">Notes (optional)</label>
          <textarea id="bucket-notes" name="notes" rows={3} value={values.notes}
            onChange={(event) => setValues({ ...values, notes: event.target.value })} />
        </div>
      </fieldset>
      <div className={styles.actions}>
        <button type="submit" className="primary-link" disabled={pending}>
          {pending ? "Saving…" : target.revision === null ? "Save item" : "Save changes"}
        </button>
      </div>
      {error && <p role="alert" className="form-error">{error}</p>}
    </form>
  );
}
