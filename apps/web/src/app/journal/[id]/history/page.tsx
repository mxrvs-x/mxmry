import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { entryColumns, entryPageSize, journalHistoryError, journalLoadError, parseJournalPage, requireJournalSession } from "../../data";
import { formatJournalDate } from "../../dates";
import { journalDocumentForBody } from "../../document";
import { isEntryId } from "../../draft";
import { EntryProse } from "../../entry-prose";
import journalStyles from "../../journal.module.css";
import JournalLoading from "../../loading";
import { RestoreForm } from "./restore-form";
import styles from "./history.module.css";

export const metadata: Metadata = { title: "Journal history | mxmry" };

const timeLabel = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Manila" });
const versionFields = "revision, journal_date, title, body, body_doc, status, kind, restored_from_revision, saved_at";
const versionLabels: Record<string, string> = {
  starting: "Starting version",
  saved: "Saved draft",
  completed: "Marked complete",
  before_restore: "Before restore",
  restored: "Restored version",
  before_edit: "Before edit",
  edited: "Edited completed entry",
};

function EntryPreview({ entry }: {
  entry: { title: string | null; journal_date: string; status: string; body: string; body_doc: unknown };
}) {
  return (
    <>
      <h3>{entry.title || "Untitled entry"}</h3>
      <p className={journalStyles.entryMeta}>
        <time dateTime={entry.journal_date}>{formatJournalDate(entry.journal_date)}</time>
        <span>{entry.status === "completed" ? "Completed" : "Draft"}</span>
      </p>
      {entry.body.trim()
        ? <EntryProse body={entry.body} document={journalDocumentForBody(entry.body_doc, entry.body)} />
        : <p>This version has no writing.</p>}
    </>
  );
}

export default function JournalHistoryPage(props: PageProps<"/journal/[id]/history">) {
  return (
    <Suspense fallback={<JournalLoading />}>
      <JournalHistory {...props} />
    </Suspense>
  );
}

async function JournalHistory({ params, searchParams }: PageProps<"/journal/[id]/history">) {
  const { supabase, account } = await requireJournalSession();
  const [{ id }, { page: pageParam, version: versionParam }] = await Promise.all([params, searchParams]);
  if (!isEntryId(id)) notFound();

  const page = parseJournalPage(pageParam);
  const requested = typeof versionParam === "string" && /^\d+$/.test(versionParam) ? Number(versionParam) : null;
  const version = requested !== null && requested >= 1 && requested <= 2_147_483_647 ? requested : null;
  const start = (page - 1) * entryPageSize;
  const historyPath = `/journal/${id}/history`;
  const [current, snapshots] = await Promise.all([
    supabase.from("journal_entries").select(entryColumns).eq("id", id).maybeSingle(),
    supabase.from("journal_entry_versions")
      .select("revision, kind, saved_at")
      .eq("entry_id", id).order("revision", { ascending: false }).range(start, start + entryPageSize),
  ]);

  if (current.error) return <p className="form-error" role="alert">{journalLoadError(current.error.code)}</p>;
  if (!current.data) notFound();
  if (current.data.trashed_at) redirect(`/journal/${id}`);

  const versions = snapshots.data?.slice(0, entryPageSize) ?? [];
  const hasNext = (snapshots.data?.length ?? 0) > entryPageSize;
  const selected = version ?? versions[0]?.revision;
  const preview = selected ? await supabase.from("journal_entry_versions")
    .select(versionFields).eq("entry_id", id).eq("revision", selected).maybeSingle() : null;
  const historyError = snapshots.error ?? preview?.error;

  return (
    <>
      <div className={journalStyles.heading}>
        <h1>History</h1>
        <Link className={journalStyles.backLink} href={`/journal/${id}`}>Back to entry</Link>
      </div>
      {historyError ? (
        <p className="form-error" role="alert">{journalHistoryError(historyError.code, "We couldn’t load your revision history. Please try again.")}</p>
      ) : (
        <div className={styles.layout}>
          <nav id="history-versions" className={styles.versions} aria-labelledby="revision-list">
            <h2 id="revision-list">Saved versions</h2>
            {versions.length > 0 ? (
              <ul className={journalStyles.entries}>
                {versions.map((snapshot) => (
                  <li key={snapshot.revision}>
                    <Link
                      href={`${historyPath}?version=${snapshot.revision}&page=${page}#version-preview`}
                      aria-current={selected === snapshot.revision ? "page" : undefined}
                      prefetch={false}
                    >
                      <strong>{versionLabels[snapshot.kind] ?? "Saved version"}</strong>
                      <time dateTime={snapshot.saved_at}>{timeLabel.format(new Date(snapshot.saved_at))}</time>
                      <span className={styles.revision}>Revision {snapshot.revision}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <p>{page > 1 ? "No versions on this page." : "Save or complete the draft to start its history."}</p>}
            {(page > 1 || hasNext) && (
              <div className={journalStyles.actions}>
                {page > 1 && <Link href={`${historyPath}?page=${page - 1}#history-versions`}>Previous page</Link>}
                {hasNext && <Link href={`${historyPath}?page=${page + 1}#history-versions`}>Next page</Link>}
              </div>
            )}
          </nav>
          <div className={styles.panels}>
            <section className={styles.panel} id="version-preview" aria-labelledby="selected-revision">
              <h2 id="selected-revision">{preview?.data ? `Revision ${preview.data.revision}` : "Version preview"}</h2>
              {preview?.data ? (
                <>
                  {preview.data.restored_from_revision && (
                    <p className={styles.revision}>Restored from revision {preview.data.restored_from_revision}.</p>
                  )}
                  <EntryPreview entry={preview.data} />
                  {current.data.archived_at ? (
                    <p className={styles.revision}>Unarchive the entry to restore a version.</p>
                  ) : preview.data.revision < current.data.revision ? (
                    <RestoreForm
                      key={preview.data.revision}
                      ownerId={account.id}
                      id={id}
                      expected={current.data.revision}
                      version={preview.data.revision}
                      completed={preview.data.status === "completed"}
                    />
                  ) : <p className={styles.revision}>This is the current revision.</p>}
                </>
              ) : <p>{version ? "This revision is unavailable." : "Saved versions will appear here."}</p>}
            </section>
            <details className={styles.panel}>
              <summary>Compare with current entry</summary>
              <p className={styles.revision}>Revision {current.data.revision}</p>
              <EntryPreview entry={current.data} />
            </details>
          </div>
        </div>
      )}
    </>
  );
}
