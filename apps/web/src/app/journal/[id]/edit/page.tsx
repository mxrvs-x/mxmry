import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { entryColumns, journalLoadError, journalTagSuggestions, requireJournalSession } from "../../data";
import { journalDocumentForBody } from "../../document";
import { isEntryId } from "../../draft";
import { DraftForm } from "../../draft-form";
import styles from "../../journal.module.css";
import JournalLoading from "../../loading";
import { isJournalMood, readJournalTags } from "../../organization";

export const metadata: Metadata = { title: "Edit completed entry | mxmry" };

export default function EditCompletedEntryPage(props: PageProps<"/journal/[id]/edit">) {
  return (
    <Suspense fallback={<JournalLoading />}>
      <EditCompletedEntry {...props} />
    </Suspense>
  );
}

async function EditCompletedEntry({ params, searchParams }: PageProps<"/journal/[id]/edit">) {
  const { supabase, account } = await requireJournalSession();
  const [{ id }, { recover }] = await Promise.all([params, searchParams]);
  if (!isEntryId(id)) notFound();

  const recoveryId = typeof recover === "string" && isEntryId(recover) ? recover : undefined;
  const entryPath = `/journal/${id}`;
  const { data: entry, error } = await supabase.from("journal_entries")
    .select(entryColumns).eq("id", id).maybeSingle();

  if (error && !recoveryId) return <p className="form-error" role="alert">{journalLoadError(error.code)}</p>;
  if (!entry && !recoveryId) notFound();
  if (entry?.status !== "completed" || entry.trashed_at || entry.archived_at) {
    redirect(recoveryId ? `${entryPath}?recover=${recoveryId}` : entryPath);
  }

  return (
    <>
      <div className={styles.heading}>
        <h1>Edit completed entry</h1>
        <Link className={styles.backLink} href={entryPath}>Back to entry</Link>
      </div>
      <DraftForm
        key={`${entry.id}:${entry.revision}`}
        ownerId={account.id}
        id={entry.id}
        writerId={randomUUID()}
        revision={entry.revision}
        recoveryId={recoveryId}
        editingCompleted
        tagSuggestions={await journalTagSuggestions(supabase)}
        initialFields={{
          journal_date: entry.journal_date,
          title: entry.title ?? "",
          body: entry.body,
          document: journalDocumentForBody(entry.body_doc, entry.body),
          mood: isJournalMood(entry.mood) ? entry.mood : null,
          tags: readJournalTags(entry.tags) ?? [],
          favorite: entry.favorite,
        }}
      />
    </>
  );
}
