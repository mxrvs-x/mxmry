import Link from "next/link";
import { Suspense } from "react";
import { requireRequestSession } from "@/lib/supabase";
import { entryPageSize, parseJournalPage } from "../../journal/data";
import { formatJournalDate } from "../../journal/dates";
import styles from "../../journal/journal.module.css";
import { poemLoadError, poemSummaryColumns } from "../data";
import PoemsLoading from "../loading";

export default function PoemTrashPage(props: PageProps<"/poems/trash">) {
  return (
    <Suspense fallback={<PoemsLoading />}>
      <PoemTrashContent {...props} />
    </Suspense>
  );
}

async function PoemTrashContent({ searchParams }: PageProps<"/poems/trash">) {
  const { supabase, account } = await requireRequestSession();
  const { page, deleted } = await searchParams;
  const pageNumber = parseJournalPage(page);
  const start = (pageNumber - 1) * entryPageSize;
  const { data, error } = await supabase.from("poems")
    .select(poemSummaryColumns)
    .eq("owner_id", account.id)
    .not("trashed_at", "is", null)
    .order("trashed_at", { ascending: false })
    .order("id", { ascending: false })
    .range(start, start + entryPageSize);
  const poems = data?.slice(0, entryPageSize) ?? [];
  const hasNext = (data?.length ?? 0) > entryPageSize;

  return (
    <>
      <div className={styles.heading}>
        <h1>Poems Trash</h1>
        <Link className={styles.backLink} href="/poems">Back to poems</Link>
      </div>
      {deleted === "1" && <p role="status">Poem permanently deleted.</p>}
      {error ? (
        <p className="form-error" role="alert">{poemLoadError(error.code, "Couldn’t load Trash. Reload to try again.")}</p>
      ) : (
        <>
          {poems.length ? (
            <ul className={styles.entries}>
              {poems.map((poem) => (
                <li key={poem.id}>
                  <Link href={`/poems/${poem.id}`} prefetch={false}>
                    <strong>{poem.title || "Untitled poem"}</strong>
                    <span className={styles.entryMeta}>
                      <time dateTime={poem.date_written}>{formatJournalDate(poem.date_written)}</time>
                      <span>{poem.status === "completed" ? "Completed" : "Draft"}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : <p>{pageNumber > 1 ? "No poems on this page." : "Trash is empty."}</p>}
          {(pageNumber > 1 || hasNext) && (
            <nav className={styles.actions} aria-label="Poems Trash pages">
              {pageNumber > 1 && <Link href={`/poems/trash?page=${pageNumber - 1}`}>Previous page</Link>}
              {hasNext && <Link href={`/poems/trash?page=${pageNumber + 1}`}>Next page</Link>}
            </nav>
          )}
        </>
      )}
    </>
  );
}
