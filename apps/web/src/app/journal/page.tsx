import Link from "next/link";
import { Suspense } from "react";
import { entryPageSize, entrySummaryColumns, journalLoadError, parseJournalPage, requireJournalSession } from "./data";
import { formatJournalDate } from "./dates";
import { JournalLabels } from "./journal-labels";
import JournalLoading from "./loading";
import { RecoveryList } from "./recovery-list";
import styles from "./journal.module.css";

export default function JournalPage(props: PageProps<"/journal">) {
  return (
    <Suspense fallback={<JournalLoading />}>
      <JournalContent {...props} />
    </Suspense>
  );
}

async function JournalContent({ searchParams }: PageProps<"/journal">) {
  const { supabase, account } = await requireJournalSession();
  const { page: pageParam, status: statusParam } = await searchParams;
  const showCompleted = statusParam === "completed";
  const page = parseJournalPage(pageParam);
  const start = (page - 1) * entryPageSize;
  const [{ data, error }, completion] = await Promise.all([
    supabase
      .from("journal_entries")
      .select(entrySummaryColumns)
      .eq("status", showCompleted ? "completed" : "draft")
      .is("trashed_at", null)
      .is("archived_at", null)
      .order("updated_at", { ascending: false })
      .order("id", { ascending: false })
      .range(start, start + entryPageSize),
    supabase.rpc("journal_completed_day_count"),
  ]);

  const entries = data?.slice(0, entryPageSize) ?? [];
  const hasNext = (data?.length ?? 0) > entryPageSize;
  const emptyMessage = showCompleted ? "No completed entries yet." : "No drafts yet.";
  const pageLink = (number: number) => `/journal?page=${number}${showCompleted ? "&status=completed" : ""}`;

  return (
    <>
      <div className={styles.heading}>
        <h1>Journal</h1>
        <Link className="primary-link" href="/journal/new">Write entry</Link>
      </div>
      <p className={styles.entryMeta}>
        {completion.error
          ? "Completed day count is unavailable."
          : `${completion.data} completed ${completion.data === 1 ? "day" : "days"}`}
      </p>
      <RecoveryList ownerId={account.id} />
      <nav className={styles.filters} aria-label="Entry status">
        <Link href="/journal" aria-current={showCompleted ? undefined : "page"}>Drafts</Link>
        <Link href="/journal?status=completed" aria-current={showCompleted ? "page" : undefined}>Completed</Link>
      </nav>
      {error ? (
        <p className="form-error" role="alert">{journalLoadError(error.code)}</p>
      ) : (
        <>
          {entries.length > 0 ? (
            <ul className={styles.entries}>
              {entries.map((entry) => (
                <li key={entry.id}>
                  <Link href={`/journal/${entry.id}`} prefetch={false}>
                    <strong>{entry.title || "Untitled entry"}</strong>
                    <time dateTime={entry.journal_date}>{formatJournalDate(entry.journal_date)}</time>
                    <JournalLabels mood={entry.mood} tags={entry.tags} favorite={entry.favorite} />
                  </Link>
                </li>
              ))}
            </ul>
          ) : <p>{page === 1 ? emptyMessage : "No entries on this page."}</p>}
          {(page > 1 || hasNext) && (
            <nav className={styles.actions} aria-label="Journal pages">
              {page > 1 && <Link href={pageLink(page - 1)}>Previous page</Link>}
              {hasNext && <Link href={pageLink(page + 1)}>Next page</Link>}
            </nav>
          )}
        </>
      )}
    </>
  );
}
