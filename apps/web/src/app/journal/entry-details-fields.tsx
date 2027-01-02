"use client";

import type { DraftFields } from "./draft";
import { WritingLabelsFields } from "./writing-labels-fields";
import styles from "./journal.module.css";

export function EntryDetailsFields({ fields, onChange, tagSuggestions }: {
  fields: DraftFields;
  onChange: (changes: Partial<DraftFields>) => void;
  tagSuggestions: string[];
}) {
  return (
    <div className={styles.entryDetails}>
      <WritingLabelsFields idPrefix="entry" mood={fields.mood} tags={fields.tags ?? []}
        onMoodChange={(mood) => onChange({ mood })} onTagsChange={(tags) => onChange({ tags })}
        tagSuggestions={tagSuggestions} />
      <label className={styles.confirmation}>
        <input type="checkbox" checked={Boolean(fields.favorite)} onChange={(event) => onChange({ favorite: event.target.checked })} />
        Favorite
      </label>
    </div>
  );
}
