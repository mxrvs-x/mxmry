"use client";

import { useState } from "react";
import { isJournalMood, journalMoods, journalTagLength, journalTagLimit, normalizeJournalTag, type JournalMood } from "./organization";
import styles from "./journal.module.css";

export function WritingLabelsFields({ idPrefix, mood, tags, onMoodChange, onTagsChange, tagSuggestions = [] }: {
  idPrefix: string;
  mood?: JournalMood | null;
  tags: string[];
  onMoodChange: (mood: JournalMood | null) => void;
  onTagsChange: (tags: string[]) => void;
  tagSuggestions?: string[];
}) {
  const [input, setInput] = useState("");
  const [tagError, setTagError] = useState("");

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
      setTagError(`Use up to ${journalTagLimit} tags.`);
      return;
    }
    onTagsChange([...tags, tag].sort());
    setInput("");
    setTagError("");
  }

  return (
    <>
      <div className={styles.field}>
        <label htmlFor={`${idPrefix}-mood`}>Mood</label>
        <select id={`${idPrefix}-mood`} name="mood" value={mood ?? ""} onChange={(event) => {
          const value = event.target.value;
          onMoodChange(isJournalMood(value) ? value : null);
        }}>
          <option value="">No mood selected</option>
          {Object.entries(journalMoods).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>
      <div className={styles.field}>
        <label htmlFor={`${idPrefix}-tag`}>Tags</label>
        <div className={styles.tagInput}>
          <input
            id={`${idPrefix}-tag`}
            list={`${idPrefix}-tag-suggestions`}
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
          <datalist id={`${idPrefix}-tag-suggestions`}>
            {tagSuggestions.filter((tag) => !tags.includes(tag)).map((tag) => <option key={tag} value={tag} />)}
          </datalist>
        </div>
        {tags.length > 0 && (
          <ul className={styles.tagList} aria-label="Tags">
            {tags.map((tag) => (
              <li key={tag}>
                <input type="hidden" name="tags" value={tag} />
                <button
                  className={styles.tag}
                  type="button"
                  aria-label={`Remove tag ${tag}`}
                  onClick={() => { onTagsChange(tags.filter((value) => value !== tag)); setTagError(""); }}
                >
                  {tag} <span aria-hidden="true">×</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {tagError && <p className="form-error" role="alert">{tagError}</p>}
      </div>
    </>
  );
}
