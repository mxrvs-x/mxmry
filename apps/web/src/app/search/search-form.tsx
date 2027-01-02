"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { formatJournalDate } from "../journal/dates";
import { JournalLabels } from "../journal/journal-labels";
import { searchWriting, type WritingSearchCriteria } from "./actions";
import { journalMoods, journalTagLength } from "../journal/organization";
import styles from "../journal/journal.module.css";

const initialCriteria: WritingSearchCriteria = {
  kind: "", text: "", mood: "", tag: "", status: "", favorite: false,
  period: "", month: "", year: "", from: "", through: "",
};

export function WritingSearchForm({ ownerId, initialKind, tagSuggestions }: {
  ownerId: string;
  initialKind: string;
  tagSuggestions: string[];
}) {
  const [criteria, setCriteria] = useState({ ...initialCriteria, kind: initialKind });
  const [result, action, pending] = useActionState(searchWriting.bind(null, ownerId), null);

  return (
    <>
      <form action={action} className={styles.editor}>
        <fieldset className={styles.fields} disabled={pending}>
          <div className={styles.field}>
            <label htmlFor="writing-search-text">Title or text</label>
            <input id="writing-search-text" type="search" name="text" maxLength={160}
              value={criteria.text} onChange={(event) => setCriteria({ ...criteria, text: event.target.value })} />
          </div>
          <div className={styles.searchFilters}>
            <div className={styles.field}>
              <label htmlFor="writing-search-kind">Type</label>
              <select id="writing-search-kind" name="kind" value={criteria.kind}
                onChange={(event) => setCriteria({ ...criteria, kind: event.target.value })}>
                <option value="">All</option>
                <option value="journal">Journals</option>
                <option value="poem">Poems</option>
              </select>
            </div>
            <div className={styles.field}>
              <label htmlFor="writing-search-mood">Mood</label>
              <select id="writing-search-mood" name="mood" value={criteria.mood}
                onChange={(event) => setCriteria({ ...criteria, mood: event.target.value })}>
                <option value="">Any mood</option>
                {Object.entries(journalMoods).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </div>
            <div className={styles.field}>
              <label htmlFor="writing-search-tag">Tag</label>
              <input id="writing-search-tag" name="tag" list="writing-search-tags" maxLength={journalTagLength * 2}
                value={criteria.tag} onChange={(event) => setCriteria({ ...criteria, tag: event.target.value })} />
              <datalist id="writing-search-tags">
                {tagSuggestions.map((tag) => <option key={tag} value={tag} />)}
              </datalist>
            </div>
            <div className={styles.field}>
              <label htmlFor="writing-search-status">Status</label>
              <select id="writing-search-status" name="status" value={criteria.status}
                onChange={(event) => setCriteria({ ...criteria, status: event.target.value })}>
                <option value="">Any status</option>
                <option value="draft">Draft</option>
                <option value="completed">Completed</option>
              </select>
            </div>
          </div>
          <div className={styles.searchFilters}>
            <div className={styles.field}>
              <label htmlFor="writing-search-period">Date</label>
              <select id="writing-search-period" name="period" value={criteria.period}
                onChange={(event) => setCriteria({ ...criteria, period: event.target.value })}>
                <option value="">Any date</option>
                <option value="month">Month</option>
                <option value="year">Year</option>
                <option value="range">Custom date range</option>
              </select>
            </div>
            {criteria.period === "month" && (
              <div className={styles.field}>
                <label htmlFor="writing-search-month">Month</label>
                <input id="writing-search-month" type="month" name="month" required
                  min="0001-01" max="9999-12" placeholder="YYYY-MM" pattern="[0-9]{4}-[0-9]{2}"
                  value={criteria.month} onChange={(event) => setCriteria({ ...criteria, month: event.target.value })} />
              </div>
            )}
            {criteria.period === "year" && (
              <div className={styles.field}>
                <label htmlFor="writing-search-year">Year</label>
                <input id="writing-search-year" name="year" inputMode="numeric" required
                  maxLength={4} placeholder="YYYY" pattern="[0-9]{4}"
                  value={criteria.year} onChange={(event) => setCriteria({ ...criteria, year: event.target.value })} />
              </div>
            )}
            {criteria.period === "range" && (
              <>
                <div className={styles.field}>
                  <label htmlFor="writing-search-from">Start date</label>
                  <input id="writing-search-from" type="date" name="from" min="0001-01-01" max="9999-12-31" required
                    value={criteria.from} onChange={(event) => setCriteria({ ...criteria, from: event.target.value })} />
                </div>
                <div className={styles.field}>
                  <label htmlFor="writing-search-through">End date</label>
                  <input id="writing-search-through" type="date" name="through" min="0001-01-01" max="9999-12-31" required
                    value={criteria.through} onChange={(event) => setCriteria({ ...criteria, through: event.target.value })} />
                </div>
              </>
            )}
          </div>
          <label className={styles.confirmation}>
            <input type="checkbox" name="favorite" value="yes" checked={criteria.favorite}
              onChange={(event) => setCriteria({ ...criteria, favorite: event.target.checked })} />
            Favorites only
          </label>
        </fieldset>
        <div className={styles.actions}>
          <button className="primary-link" disabled={pending}>{pending ? "Searching…" : "Search"}</button>
        </div>
      </form>
      {result && (
        <section className={styles.searchResults} aria-labelledby="writing-results" aria-busy={pending}>
          <h2 id="writing-results">Results</h2>
          {result.error ? <p role="alert" className="form-error">{result.error}</p> : (
            <>
              {result.entries.length ? (
                <ul className={styles.entries}>
                  {result.entries.map((entry) => (
                    <li key={`${entry.kind}:${entry.id}`}>
                      <Link href={`/${entry.kind === "poem" ? "poems" : "journal"}/${entry.id}`} prefetch={false}>
                        <strong>{entry.title || (entry.kind === "poem" ? "Untitled poem" : "Untitled entry")}</strong>
                        <span className={styles.entryMeta}>
                          <span>{entry.kind === "poem" ? "Poem" : "Journal"}</span>
                          <time dateTime={entry.written_on}>{formatJournalDate(entry.written_on)}</time>
                          <span>{entry.status === "completed" ? "Completed" : "Draft"}{entry.archived ? " · Archived" : ""}</span>
                        </span>
                        <JournalLabels mood={entry.mood} tags={entry.tags} favorite={entry.favorite} />
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : <p role="status">No matches found.</p>}
              {(result.hasNext || result.page > 1) && (
                <form action={action} className={styles.actions} aria-label="Search pages">
                  {Object.entries(result.criteria).map(([name, value]) => (
                    <input key={name} type="hidden" name={name} value={typeof value === "boolean" ? (value ? "yes" : "no") : value} />
                  ))}
                  {result.page > 1 && (
                    <button className={styles.secondaryButton} name="page" value={result.page - 1} disabled={pending}>Previous page</button>
                  )}
                  {result.hasNext && (
                    <button className={styles.secondaryButton} name="page" value={result.page + 1} disabled={pending}>Next page</button>
                  )}
                </form>
              )}
            </>
          )}
        </section>
      )}
    </>
  );
}
