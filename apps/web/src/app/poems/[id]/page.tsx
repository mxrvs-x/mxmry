import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireRequestSession } from "@/lib/supabase";
import { FavoriteToggle } from "../../favorite-toggle";
import { formatJournalDate } from "../../journal/dates";
import { isEntryId } from "../../journal/draft";
import { JournalLabels } from "../../journal/journal-labels";
import styles from "../../journal/journal.module.css";
import { isJournalMood, readJournalTags } from "../../journal/organization";
import { changePoemFavorite } from "../actions";
import { poemColumns, poemLoadError } from "../data";
import PoemsLoading from "../loading";
import { PoemForm } from "../poem-form";
import { PoemCover } from "../poem-cover";
import { PoemTrashForm } from "../poem-trash-form";
import poemStyles from "../poems.module.css";

export default function PoemPage(props: PageProps<"/poems/[id]">) {
  return (
    <Suspense fallback={<PoemsLoading />}>
      <PoemContent {...props} />
    </Suspense>
  );
}

async function PoemContent({ params, searchParams }: PageProps<"/poems/[id]">) {
  const { supabase, account } = await requireRequestSession();
  const [{ id }, { saved, edit, action }] = await Promise.all([params, searchParams]);
  if (!isEntryId(id)) notFound();
  const { data: poem, error } = await supabase.from("poems").select(poemColumns)
    .eq("id", id).eq("owner_id", account.id).maybeSingle();
  if (error) return <p className="form-error" role="alert">{poemLoadError(error.code, "Couldn’t load the poem. Reload to try again.")}</p>;
  if (!poem) notFound();

  const completed = poem.status === "completed";
  const inTrash = Boolean(poem.trashed_at);
  const target = { id: poem.id, ownerId: account.id, revision: poem.revision };
  const poemPath = `/poems/${id}`;
  const title = poem.title || "Untitled poem";
  const mood = isJournalMood(poem.mood) ? poem.mood : null;
  const tags = readJournalTags(poem.tags) ?? [];
  const date = <time dateTime={poem.date_written}>{formatJournalDate(poem.date_written)}</time>;

  if ((!inTrash && action === "trash") || (inTrash && action === "delete")) {
    return (
      <>
        <div className={styles.heading}>
          <h1>{inTrash ? "Permanently delete this poem?" : "Move this poem to Trash?"}</h1>
          <Link className={styles.backLink} href={poemPath}>Back to poem</Link>
        </div>
        <p><strong>{title}</strong></p>
        <p className={styles.entryMeta}>{date}</p>
        {!inTrash && <p>You can restore this poem from Trash.</p>}
        <PoemTrashForm {...target} operation={inTrash ? "delete" : "trash"} />
      </>
    );
  }

  if (!inTrash && (!completed || edit === "1")) {
    return (
      <>
        <div className={styles.heading}>
          <h1>{completed ? "Edit completed poem" : "Edit poem draft"}</h1>
          <Link className={styles.backLink} href={completed ? poemPath : "/poems"}>
            {completed ? "Back to poem" : "Back to drafts"}
          </Link>
        </div>
        <PoemForm key={`${poem.id}:${poem.revision}`}
          target={target}
          initialFields={{
            title: poem.title ?? "", date_written: poem.date_written, body: poem.body,
            inspiration: poem.inspiration ?? "", theme: poem.theme ?? "", mood, tags,
          }}
          saved={!completed && saved === "1"} editingCompleted={completed} />
        {!completed && (
          <p><Link className={styles.dangerLink} href={`${poemPath}?action=trash`} prefetch={false}>Move to Trash</Link></p>
        )}
      </>
    );
  }

  return (
    <article>
      <div className={styles.heading}>
        <h1 className={poemStyles.title}>{title}</h1>
        <Link className={styles.backLink} href={inTrash ? "/poems/trash" : "/poems?status=completed"}>
          {inTrash ? "Back to Trash" : "Back to completed poems"}
        </Link>
      </div>
      <p className={styles.entryMeta}>
        {date}
        {inTrash && <span>{completed ? "Completed" : "Draft"} · In Trash</span>}
      </p>
      <PoemCover id={poem.id} />
      <div className={poemStyles.verse}>{poem.body}</div>
      {(poem.inspiration || poem.theme || mood || tags.length > 0) && (
        <section aria-labelledby="poem-details" className={poemStyles.details}>
          <h2 id="poem-details">Poem details</h2>
          <JournalLabels mood={mood} tags={tags} />
          {(poem.inspiration || poem.theme) && (
            <dl>
              {poem.inspiration && <><dt>Inspiration</dt><dd>{poem.inspiration}</dd></>}
              {poem.theme && <><dt>Theme</dt><dd>{poem.theme}</dd></>}
            </dl>
          )}
        </section>
      )}
      <div className={styles.actions}>
        {inTrash ? (
          <>
            {poem.cover_purge_started_at
              ? <p role="status">Permanent deletion is in progress. Open the confirmation to finish.</p>
              : <PoemTrashForm {...target} operation="restore" />}
            <Link className={styles.dangerLink} href={`${poemPath}?action=delete`} prefetch={false}>Delete permanently</Link>
          </>
        ) : (
          <>
            <Link className={styles.secondaryButton} href={`${poemPath}?edit=1`} prefetch={false}>Edit poem</Link>
            <FavoriteToggle key={String(poem.favorite)} favorite={poem.favorite}
              changeFavorite={changePoemFavorite.bind(null, account.id, poem.id)} />
            <Link className={styles.dangerLink} href={`${poemPath}?action=trash`} prefetch={false}>Move to Trash</Link>
          </>
        )}
      </div>
    </article>
  );
}
