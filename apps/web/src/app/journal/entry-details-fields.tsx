"use client";

import { useState } from "react";
import type { DraftFields } from "./draft";
import { isJournalMood, journalMoods, journalTagLength, journalTagLimit, normalizeJournalTag } from "./organization";
import styles from "./journal.module.css";

export function EntryDetailsFields({ fields, onChange, tagSuggestions }: {
  fields: DraftFields;
  onChange: (changes: Partial<DraftFields>) => void;
  tagSuggestions: string[];
}) {
  const [input, setInput] = useState("");
  const [tagError, setTagError] = useState("");
  const tags = fields.tags ?? [];

  function addTag() {
    const tag = normalizeJournalTag(input);
    if (!tag) return;
    if (tags.includes(tag)) {
      setInput("");
      return;
    }
    if (Array.from(tag).length > journalTagLength) {
      setTagError(`Use ${journalTagLength} characters or fewer for a tag.`);
      return;
    }
    if (tags.length >= journalTagLimit) {
      setTagError(`An entry can have up to ${journalTagLimit} tags.`);
      return;
    }
    onChange({ tags: [...tags, tag].sort() });
    setInput("");
    setTagError("");
  }

  return (
    <div className={styles.entryDetails}>
      <div className={styles.field}>
        <label htmlFor="entry-mood">Mood</label>
        <select id="entry-mood" value={fields.mood ?? ""} onChange={(event) => {
          const value = event.target.value;
          onChange({ mood: isJournalMood(value) ? value : null });
        }}>
          <option value="">No mood selected</option>
          {Object.entries(journalMoods).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>
      <div className={styles.field}>
        <label htmlFor="entry-tag">Tags</label>
        <div className={styles.tagInput}>
          <input
            id="entry-tag"
            list="entry-tag-suggestions"
            value={input}
            onChange={(event) => { setInput(event.target.value); setTagError(""); }}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                event.preventDefault();
                addTag();
              }
            }}
          />
          <button className={styles.secondaryButton} type="button" onClick={addTag}>Add tag</button>
          <datalist id="entry-tag-suggestions">
            {tagSuggestions.filter((tag) => !tags.includes(tag)).map((tag) => <option key={tag} value={tag} />)}
          </datalist>
        </div>
        {tags.length > 0 && (
          <ul className={styles.tagList} aria-label="Entry tags">
            {tags.map((tag) => (
              <li key={tag}>
                <button
                  className={styles.tag}
                  type="button"
                  aria-label={`Remove tag ${tag}`}
                  onClick={() => { onChange({ tags: tags.filter((value) => value !== tag) }); setTagError(""); }}
                >
                  {tag} <span aria-hidden="true">×</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {tagError && <p className="form-error" role="alert">{tagError}</p>}
      </div>
      <label className={styles.confirmation}>
        <input type="checkbox" checked={Boolean(fields.favorite)} onChange={(event) => onChange({ favorite: event.target.checked })} />
        Favorite
      </label>
    </div>
  );
}
