import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { journalEntryWasDeleted, journalTagSuggestions, requireJournalSession } from "../data";
import { isJournalDate, todayJournalDate } from "../dates";
import { isEntryId } from "../draft";
import { DraftForm } from "../draft-form";
import styles from "../journal.module.css";
import JournalLoading from "../loading";
import { RecoveryList } from "../recovery-list";

export default function NewJournalDraftPage(props: PageProps<"/journal/new">) {
  return (
    <Suspense fallback={<JournalLoading />}>
      <NewJournalDraft {...props} />
    </Suspense>
  );
}

async function NewJournalDraft({ searchParams }: PageProps<"/journal/new">) {
  const { supabase, account } = await requireJournalSession();
  const { date, draft, recover } = await searchParams;
  const journalDate = typeof date === "string" && isJournalDate(date) ? date : todayJournalDate();
  const recoveryId = typeof recover === "string" && isEntryId(recover) ? recover : undefined;
  const resumedDraft = typeof draft === "string" && isEntryId(draft) ? draft : null;
  const id = resumedDraft ?? randomUUID();

  if (resumedDraft) {
    const { data } = await supabase.from("journal_entries").select("id").eq("id", id).maybeSingle();
    if (data) redirect(`/journal/${id}${recoveryId ? `?recover=${recoveryId}` : ""}`);
    if (await journalEntryWasDeleted(supabase, id)) redirect(`/journal/trash?deleted=${id}`);
  }

  return (
    <>
      <div className={styles.heading}><h1>Write entry</h1></div>
      {!recoveryId && <RecoveryList ownerId={account.id} excludeEntryId={id} />}
      <DraftForm
        key={id}
        ownerId={account.id}
        id={id}
        writerId={randomUUID()}
        revision={null}
        recoveryId={recoveryId}
        tagSuggestions={await journalTagSuggestions(supabase)}
        initialFields={{ journal_date: journalDate, title: "", body: "" }}
      />
    </>
  );
}
