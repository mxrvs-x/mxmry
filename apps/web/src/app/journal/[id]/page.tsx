import { randomUUID } from "node:crypto";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { entryColumns, journalEntryWasDeleted, journalLoadError, journalTagSuggestions, requireJournalSession } from "../data";
import { formatJournalDate } from "../dates";
import { journalDocumentForBody } from "../document";
import { isEntryId } from "../draft";
import { DraftForm } from "../draft-form";
import { EntryProse } from "../entry-prose";
import { EntryStateForm } from "../entry-state-form";
import { DeletedEntryNotice } from "../deleted-entry-notice";
import { FavoriteButton } from "../favorite-button";
import { JournalLabels } from "../journal-labels";
import { JournalAttachments } from "../journal-attachments";
import styles from "../journal.module.css";
import JournalLoading from "../loading";
import { isJournalMood, readJournalTags } from "../organization";

export default function JournalEntryPage(props: PageProps<"/journal/[id]">) {
  return (
    <Suspense fallback={<JournalLoading />}>
      <JournalEntry {...props} />
    </Suspense>
  );
}

async function JournalEntry({ params, searchParams }: PageProps<"/journal/[id]">) {
  const { supabase, account } = await requireJournalSession();
  const [{ id }, { recover }] = await Promise.all([params, searchParams]);
  if (!isEntryId(id)) notFound();
  const recoveryId = typeof recover === "string" && isEntryId(recover) ? recover : undefined;

  const { data: entry, error } = await supabase
    .from("journal_entries")
    .select(entryColumns)
    .eq("id", id)
    .maybeSingle();

  if (!entry) {
    if (!error && await journalEntryWasDeleted(supabase, id)) {
      return (
        <>
          <DeletedEntryNotice ownerId={account.id} id={id} />
          <Link className={styles.backLink} href="/journal/trash">Back to Trash</Link>
        </>
      );
    }
    if (!recoveryId) {
      if (error) return <p className="form-error" role="alert">{journalLoadError(error.code)}</p>;
      notFound();
    }
    return (
      <>
        <div className={styles.heading}><h1>Recover writing</h1></div>
        <DraftForm
          ownerId={account.id}
          id={id}
          writerId={randomUUID()}
          revision={null}
          recoveryId={recoveryId}
          initialFields={{ journal_date: "", title: "", body: "" }}
          completed
        />
      </>
    );
  }

  const document = journalDocumentForBody(entry.body_doc, entry.body);
  const editor = {
    ownerId: account.id,
    id: entry.id,
    writerId: randomUUID(),
    revision: entry.revision,
    recoveryId,
    initialFields: {
      journal_date: entry.journal_date, title: entry.title ?? "", body: entry.body, document,
      mood: isJournalMood(entry.mood) ? entry.mood : null,
      tags: readJournalTags(entry.tags) ?? [],
      favorite: entry.favorite,
    },
  };

  if (entry.trashed_at || entry.archived_at) {
    const inTrash = Boolean(entry.trashed_at);
    return (
      <article>
        <div className={styles.heading}>
          <h1>{entry.title || "Untitled entry"}</h1>
          <Link className={styles.backLink} href={inTrash ? "/journal/trash" : "/journal/archive"}>
            {inTrash ? "Back to Trash" : "Back to Archive"}
          </Link>
        </div>
        <p className={styles.entryMeta}>
          <time dateTime={entry.journal_date}>{formatJournalDate(entry.journal_date)}</time>
          <span>{inTrash ? "In Trash" : "Archived"}</span>
        </p>
        <JournalLabels mood={entry.mood} tags={entry.tags} favorite={entry.favorite} />
        <EntryProse body={entry.body} document={document} />
        <JournalAttachments entryId={id} kind="photos" />
        <JournalAttachments entryId={id} kind="files" />
        {entry.photo_purge_started_at ? (
          <p role="status">Permanent deletion is in progress. Open the confirmation to finish.</p>
        ) : (
          <EntryStateForm
            ownerId={account.id}
            id={id}
            revision={entry.revision}
            operation={inTrash ? "restore" : "unarchive"}
            label={inTrash && entry.archived_at ? "Restore to Archive" : undefined}
          />
        )}
        {inTrash ? (
          <p><Link className={styles.dangerLink} href={`/journal/${id}/delete`} prefetch={false}>Delete permanently</Link></p>
        ) : (
          <nav className={`${styles.actions} ${styles.entryLinks}`} aria-label="Archived entry">
            <Link href={`/journal/${id}/history`} prefetch={false}>History</Link>
            <Link href={`/journal/calendar?date=${entry.journal_date}`}>View date in calendar</Link>
            <Link href={`/journal/${id}/trash`} prefetch={false}>Move to Trash</Link>
          </nav>
        )}
        {recoveryId && <DraftForm {...editor} completed />}
      </article>
    );
  }

  if (entry.status === "completed") {
    return (
      <article>
        <div className={styles.heading}><h1>{entry.title || "Untitled entry"}</h1></div>
        <p className={styles.entryMeta}>
          <time dateTime={entry.journal_date}>{formatJournalDate(entry.journal_date)}</time>
          <span>Completed</span>
        </p>
        <JournalLabels mood={entry.mood} tags={entry.tags} />
        <EntryProse body={entry.body} document={document} />
        <JournalAttachments entryId={id} kind="photos" />
        <JournalAttachments entryId={id} kind="files" />
        <nav className={styles.actions} aria-label="Journal entry">
          <Link href={`/journal/${id}/edit`} prefetch={false}>Edit entry</Link>
          <Link href="/journal?status=completed">Completed entries</Link>
          <Link href={`/journal/${id}/history`} prefetch={false}>History</Link>
          <Link href={`/journal/calendar?date=${entry.journal_date}`}>View date in calendar</Link>
          <Link href={`/journal/${id}/archive`} prefetch={false}>Archive entry</Link>
          <Link href={`/journal/${id}/trash`} prefetch={false}>Move to Trash</Link>
        </nav>
        <div className={styles.entryLinks}><FavoriteButton ownerId={account.id} id={id} favorite={entry.favorite} /></div>
        {recoveryId && <DraftForm {...editor} completed />}
      </article>
    );
  }

  return (
    <>
      <div className={styles.heading}><h1>Edit draft</h1></div>
      <DraftForm
        key={`${entry.id}:${entry.revision}`}
        {...editor}
        tagSuggestions={await journalTagSuggestions(supabase)}
      />
      <p><Link className={styles.backLink} href={`/journal/calendar?date=${entry.journal_date}`}>
        View date in calendar
      </Link></p>
    </>
  );
}
