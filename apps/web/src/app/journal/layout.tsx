import type { Metadata } from "next";
import Link from "next/link";
import styles from "./journal.module.css";

export const metadata: Metadata = { title: "Journal | mxmry" };

export default function JournalLayout({ children }: LayoutProps<"/journal">) {
  return (
    <main className={styles.shell}>
      <header className={styles.header}>
        <Link className="wordmark" href="/" aria-label="mxmry home">mxmry</Link>
        <nav className={styles.navigation} aria-label="Journal navigation">
          <Link href="/journal">Journal</Link>
          <Link href="/search" prefetch={false}>Search</Link>
          <Link href="/journal/calendar" prefetch={false}>Calendar</Link>
          <Link href="/journal/statistics" prefetch={false}>Statistics</Link>
          <Link href="/journal/archive" prefetch={false}>Archive</Link>
          <Link href="/journal/trash" prefetch={false}>Trash</Link>
          <Link href="/poems">Poems</Link>
          <Link href="/bucket-list">Bucket List</Link>
        </nav>
      </header>
      {children}
    </main>
  );
}
