import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { journalLoadError, requireJournalSession } from "./data";
import { formatJournalDate } from "./dates";
import { isEntryId } from "./draft";
import { EntryStateForm, PermanentDeletionForm } from "./entry-state-form";
import styles from "./journal.module.css";

const headings = {
  archive: "Archive this entry?",
  trash: "Move to Trash?",
  delete: "Permanently delete this entry?",
};

export async function EntryConfirmation({ params, operation }: {
  params: Promise<{ id: string }>;
  operation: "archive" | "trash" | "delete";
}) {
  const { supabase, account } = await requireJournalSession();
  const { id } = await params;
  if (!isEntryId(id)) notFound();

  const { data: entry, error } = await supabase.from("journal_entries")
    .select("title, journal_date, revision, trashed_at, archived_at").eq("id", id).maybeSingle();
  if (error) return <p className="form-error" role="alert">{journalLoadError(error.code)}</p>;
  if (!entry) notFound();

  const entryPath = `/journal/${id}`;
  if (
    (operation === "delete") !== Boolean(entry.trashed_at) ||
    (operation === "archive" && entry.archived_at)
  ) redirect(entryPath);

  const target = { ownerId: account.id, id, revision: entry.revision };
  return (
    <>
      <div className={styles.heading}>
        <h1>{headings[operation]}</h1>
        <Link className={styles.backLink} href={entryPath}>Back to entry</Link>
      </div>
      <p><strong>{entry.title || "Untitled entry"}</strong></p>
      <p className={styles.entryMeta}>
        <time dateTime={entry.journal_date}>{formatJournalDate(entry.journal_date)}</time>
      </p>
      {operation === "delete" ? (
        <PermanentDeletionForm {...target} />
      ) : (
        <>
          <p>{operation === "archive"
            ? "This entry will stay on the calendar and can be unarchived."
            : "You can restore this entry from Trash."}</p>
          <EntryStateForm {...target} operation={operation} />
        </>
      )}
    </>
  );
}
