import type { Metadata } from "next";
import { Suspense } from "react";
import { journalTagSuggestions, requireJournalSession } from "../data";
import styles from "../journal.module.css";
import JournalLoading from "../loading";
import { JournalSearch } from "./search-form";

export const metadata: Metadata = { title: "Search journal | mxmry" };

export default function JournalSearchPage() {
  return (
    <>
      <div className={styles.heading}><h1>Search journal</h1></div>
      <Suspense fallback={<JournalLoading />}>
        <SearchContent />
      </Suspense>
    </>
  );
}

async function SearchContent() {
  const { supabase, account } = await requireJournalSession();
  return <JournalSearch ownerId={account.id} tagSuggestions={await journalTagSuggestions(supabase)} />;
}
