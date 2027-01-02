import { randomUUID } from "node:crypto";
import Link from "next/link";
import { Suspense } from "react";
import { requireRequestSession } from "@/lib/supabase";
import { todayJournalDate } from "../../journal/dates";
import styles from "../../journal/journal.module.css";
import PoemsLoading from "../loading";
import { PoemForm } from "../poem-form";

export default function NewPoemPage() {
  return (
    <>
      <div className={styles.heading}>
        <h1>Write poem</h1>
        <Link className={styles.backLink} href="/poems">Back to poems</Link>
      </div>
      <Suspense fallback={<PoemsLoading />}>
        <NewPoemEditor />
      </Suspense>
    </>
  );
}

async function NewPoemEditor() {
  const { account } = await requireRequestSession();
  return (
    <PoemForm target={{ id: randomUUID(), ownerId: account.id, revision: null }}
      initialFields={{
        title: "", date_written: todayJournalDate(), body: "", inspiration: "", mood: null, theme: "", tags: [],
      }} />
  );
}
