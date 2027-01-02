import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireRequestSession } from "@/lib/supabase";
import styles from "../journal/journal.module.css";
import { WritingSearchForm } from "./search-form";

export const metadata: Metadata = { title: "Search | mxmry" };

export default function SearchPage({ searchParams }: PageProps<"/search">) {
  return (
    <main className={styles.shell}>
      <header className={styles.header}>
        <Link className="wordmark" href="/" aria-label="mxmry home">mxmry</Link>
        <nav className={styles.navigation} aria-label="Search navigation">
          <Link href="/journal">Journal</Link>
          <Link href="/poems">Poems</Link>
        </nav>
      </header>
      <div className={styles.heading}><h1>Search</h1></div>
      <Suspense fallback={<p role="status">Loading search…</p>}>
        <SearchContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function SearchContent({ searchParams }: Pick<PageProps<"/search">, "searchParams">) {
  const { supabase, account } = await requireRequestSession();
  const { kind } = await searchParams;
  const initialKind = kind === "journal" || kind === "poem" ? kind : "";
  const { data } = await supabase.rpc("writing_tag_suggestions");
  const tags = Array.isArray(data) ? data.flatMap((row) => typeof row?.tag === "string" ? [row.tag] : []) : [];
  return <WritingSearchForm key={initialKind} ownerId={account.id} initialKind={initialKind} tagSuggestions={tags} />;
}
