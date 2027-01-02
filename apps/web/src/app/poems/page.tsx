import Link from "next/link";
import { Suspense } from "react";
import { requireRequestSession } from "@/lib/supabase";
import { FavoriteToggle } from "../favorite-toggle";
import { entryPageSize, parseJournalPage } from "../journal/data";
import { formatJournalDate } from "../journal/dates";
import styles from "../journal/journal.module.css";
import { changePoemFavorite } from "./actions";
import { poemLoadError, poemSummaryColumns } from "./data";
import PoemsLoading from "./loading";
import poemStyles from "./poems.module.css";

function poemsLink(completed: boolean, favorites: boolean, page = 1) {
  const query = new URLSearchParams();
  if (completed) query.set("status", "completed");
  if (favorites) query.set("favorite", "yes");
  if (page > 1) query.set("page", String(page));
  return query.size ? `/poems?${query}` : "/poems";
}

export default function PoemsPage(props: PageProps<"/poems">) {
  return (
    <Suspense fallback={<PoemsLoading />}>
      <PoemsContent {...props} />
    </Suspense>
  );
}

async function PoemsContent({ searchParams }: PageProps<"/poems">) {
  const { supabase, account } = await requireRequestSession();
  const { status, page, favorite } = await searchParams;
  const completed = status === "completed";
  const favorites = favorite === "yes";
  const pageNumber = parseJournalPage(page);
  const start = (pageNumber - 1) * entryPageSize;
  const query = supabase.from("poems")
    .select(poemSummaryColumns)
    .eq("owner_id", account.id)
    .is("trashed_at", null)
    .eq("status", completed ? "completed" : "draft");
  if (favorites) query.eq("favorite", true);
  const { data, error } = await query
    .order("date_written", { ascending: false })
    .order("id", { ascending: false })
    .range(start, start + entryPageSize);
  const poems = data?.slice(0, entryPageSize) ?? [];
  const hasNext = (data?.length ?? 0) > entryPageSize;
  const empty = favorites
    ? (completed ? "No favorite completed poems yet." : "No favorite drafts yet.")
    : (completed ? "No completed poems yet." : "No drafts yet.");

  return (
    <>
      <div className={styles.heading}>
        <h1>Poems</h1>
        <div className={styles.actions}>
          <Link className="primary-link" href="/poems/new">Write poem</Link>
          <Link className={styles.secondaryButton} href="/search">Search</Link>
        </div>
      </div>
      <div className={poemStyles.listFilters}>
        <nav className={styles.filters} aria-label="Poem status">
          <Link href={poemsLink(false, favorites)} aria-current={completed ? undefined : "page"}>Drafts</Link>
          <Link href={poemsLink(true, favorites)} aria-current={completed ? "page" : undefined}>Completed</Link>
        </nav>
        <nav className={styles.filters} aria-label="Poem favorites">
          <Link href={poemsLink(completed, false)} aria-current={favorites ? undefined : "page"}>All</Link>
          <Link href={poemsLink(completed, true)} aria-current={favorites ? "page" : undefined}>Favorites only</Link>
        </nav>
      </div>
      {error ? (
        <p className="form-error" role="alert">{poemLoadError(error.code, "Couldn’t load your poems. Reload to try again.")}</p>
      ) : (
        <>
          {poems.length ? (
            <ul className={`${styles.entries} ${poemStyles.poemList}`}>
              {poems.map((poem) => (
                <li key={poem.id}>
                  <Link href={`/poems/${poem.id}`} prefetch={false}>
                    <strong>{poem.title || "Untitled poem"}</strong>
                    <time dateTime={poem.date_written}>{formatJournalDate(poem.date_written)}</time>
                  </Link>
                  <FavoriteToggle key={String(poem.favorite)} item={poem.title || "Untitled poem"}
                    favorite={poem.favorite} changeFavorite={changePoemFavorite.bind(null, account.id, poem.id)} />
                </li>
              ))}
            </ul>
          ) : <p>{pageNumber > 1 ? "No poems on this page." : empty}</p>}
          {(pageNumber > 1 || hasNext) && (
            <nav className={styles.actions} aria-label="Poem pages">
              {pageNumber > 1 && <Link href={poemsLink(completed, favorites, pageNumber - 1)}>Previous page</Link>}
              {hasNext && <Link href={poemsLink(completed, favorites, pageNumber + 1)}>Next page</Link>}
            </nav>
          )}
        </>
      )}
    </>
  );
}
