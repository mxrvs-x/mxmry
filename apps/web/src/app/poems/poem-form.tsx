"use client";

import { useRouter } from "next/navigation";
import { useActionState, useState } from "react";
import styles from "../journal/journal.module.css";
import { WritingLabelsFields } from "../journal/writing-labels-fields";
import { savePoem } from "./actions";
import { PoemCover } from "./poem-cover";
import { poemInspirationLimit, poemThemeLimit, poemTitleLimit, type PoemFields, type PoemTarget } from "./poem";
import poemStyles from "./poems.module.css";

export function PoemForm({ target, initialFields, saved = false, editingCompleted = false }: {
  target: PoemTarget;
  initialFields: PoemFields;
  saved?: boolean;
  editingCompleted?: boolean;
}) {
  const router = useRouter();
  const [fields, setFields] = useState(initialFields);
  const [coverBusy, setCoverBusy] = useState(false);
  const [coverChanged, setCoverChanged] = useState(false);
  const [error, action, pending] = useActionState(savePoem.bind(null, target), null);
  const dirty = fields.title !== initialFields.title || fields.date_written !== initialFields.date_written ||
    fields.body !== initialFields.body || fields.inspiration !== initialFields.inspiration ||
    fields.mood !== initialFields.mood || fields.theme !== initialFields.theme ||
    JSON.stringify(fields.tags) !== JSON.stringify(initialFields.tags);

  return (
    <form action={action} className={styles.editor} aria-busy={pending || coverBusy} onSubmit={(event) => {
      if (coverBusy) event.preventDefault();
      else if (editingCompleted && !dirty && coverChanged) {
        event.preventDefault();
        router.replace(`/poems/${target.id}`);
      }
    }}>
      <fieldset disabled={pending} className={styles.fields}>
        <div className={styles.field}>
          <label htmlFor="poem-title">Title (optional)</label>
          <input id="poem-title" name="title" value={fields.title} maxLength={poemTitleLimit}
            onChange={(event) => setFields({ ...fields, title: event.target.value })} />
        </div>
        <div className={styles.field}>
          <label htmlFor="poem-date">Date written</label>
          <input id="poem-date" name="date_written" type="date" required min="0001-01-01" max="9999-12-31"
            value={fields.date_written} onChange={(event) => setFields({ ...fields, date_written: event.target.value })} />
        </div>
        <div className={styles.field}>
          <label htmlFor="poem-body">Poem text</label>
          <textarea id="poem-body" name="body" className={poemStyles.textarea} rows={12}
            value={fields.body} onChange={(event) => setFields({ ...fields, body: event.target.value })} />
        </div>
        <div className={styles.field}>
          <label htmlFor="poem-inspiration">Inspiration (optional)</label>
          <textarea id="poem-inspiration" name="inspiration" className={poemStyles.detailInput}
            rows={3} maxLength={poemInspirationLimit} value={fields.inspiration}
            onChange={(event) => setFields({ ...fields, inspiration: event.target.value })} />
        </div>
        <div className={styles.field}>
          <label htmlFor="poem-theme">Theme (optional)</label>
          <input id="poem-theme" name="theme" maxLength={poemThemeLimit} value={fields.theme}
            onChange={(event) => setFields({ ...fields, theme: event.target.value })} />
        </div>
        <div className={styles.entryDetails}>
          <WritingLabelsFields idPrefix="poem" mood={fields.mood} tags={fields.tags}
            onMoodChange={(mood) => setFields({ ...fields, mood })}
            onTagsChange={(tags) => setFields({ ...fields, tags })} />
        </div>
      </fieldset>
      {target.revision !== null ? (
        <PoemCover id={target.id} editor={{ disabled: pending, onBusy: setCoverBusy, onSaved: () => setCoverChanged(true) }} />
      ) : <small>Save the poem before adding a cover image.</small>}
      <div className={styles.actions}>
        {editingCompleted ? (
          <button type="submit" className="primary-link" name="intent" value="edit"
            disabled={pending || coverBusy || (!dirty && !coverChanged)}>
            Save changes
          </button>
        ) : (
          <>
            <button type="submit" className={styles.secondaryButton} name="intent" value="draft" disabled={pending || coverBusy}>
              Save draft
            </button>
            <button type="submit" className="primary-link" name="intent" value="complete" disabled={pending || coverBusy}>
              Mark complete
            </button>
          </>
        )}
        {pending ? <p role="status">Saving poem…</p> : saved && !dirty && !error ? <p role="status">Draft saved.</p> : null}
      </div>
      {error && <p role="alert" className="form-error">{error}</p>}
    </form>
  );
}
