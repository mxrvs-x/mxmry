import Link from "next/link";
import { entryPageSize, entrySummaryColumns, journalEntryWasDeleted, journalLoadError, parseJournalPage, requireJournalSession } from "./data";
import { formatJournalDate } from "./dates";
import { DeletedEntryNotice } from "./deleted-entry-notice";
import { isEntryId } from "./draft";
import { JournalLabels } from "./journal-labels";
import styles from "./journal.module.css";

export async function JournalFolder({ folder, searchParams }: {
  folder: "archive" | "trash";
  searchParams: PageProps<"/journal/trash">["searchParams"];
}) {
  const { supabase, account } = await requireJournalSession();
  const { page: pageParam, deleted } = await searchParams;
  const page = parseJournalPage(pageParam);
  const start = (page - 1) * entryPageSize;
  const isTrash = folder === "trash";
  const name = isTrash ? "Trash" : "Archive";
  const sortColumn = isTrash ? "trashed_at" : "archived_at";
  const list = supabase.from("journal_entries").select(entrySummaryColumns).not(sortColumn, "is", null);
  if (!isTrash) list.is("trashed_at", null);

  const [{ data, error }, showDeletion] = await Promise.all([
    list.order(sortColumn, { ascending: false }).order("id", { ascending: false })
      .range(start, start + entryPageSize),
    isTrash && typeof deleted === "string" && isEntryId(deleted) && journalEntryWasDeleted(supabase, deleted),
  ]);
  const entries = data?.slice(0, entryPageSize) ?? [];
  const hasNext = (data?.length ?? 0) > entryPageSize;

  return (
    <>
      <div className={styles.heading}><h1>{name}</h1></div>
      {showDeletion && typeof deleted === "string" && <DeletedEntryNotice ownerId={account.id} id={deleted} />}
      {error ? <p className="form-error" role="alert">{journalLoadError(error.code)}</p> : (
        <>
          {entries.length > 0 ? (
            <ul className={styles.entries}>
              {entries.map((entry) => (
                <li key={entry.id}>
                  <Link href={`/journal/${entry.id}`} prefetch={false}>
                    <strong>{entry.title || "Untitled entry"}</strong>
                    <span className={styles.entryMeta}>
                      <time dateTime={entry.journal_date}>{formatJournalDate(entry.journal_date)}</time>
                      <span>{entry.status === "completed" ? "Completed" : "Draft"}</span>
                    </span>
                    <JournalLabels mood={entry.mood} tags={entry.tags} favorite={entry.favorite} />
                  </Link>
                </li>
              ))}
            </ul>
          ) : <p>{page === 1 ? `${name} is empty.` : "No entries on this page."}</p>}
          {(page > 1 || hasNext) && (
            <nav className={styles.actions} aria-label={`${name} pages`}>
              {page > 1 && <Link href={`/journal/${folder}?page=${page - 1}`}>Previous page</Link>}
              {hasNext && <Link href={`/journal/${folder}?page=${page + 1}`}>Next page</Link>}
            </nav>
          )}
        </>
      )}
    </>
  );
}
