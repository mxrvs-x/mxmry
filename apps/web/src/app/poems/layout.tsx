import type { Metadata } from "next";
import Link from "next/link";
import styles from "../journal/journal.module.css";

export const metadata: Metadata = { title: "Poems | mxmry" };

export default function PoemsLayout({ children }: LayoutProps<"/poems">) {
  return (
    <main className={styles.shell}>
      <header className={styles.header}>
        <Link className="wordmark" href="/" aria-label="mxmry home">mxmry</Link>
        <nav className={styles.navigation} aria-label="Poems navigation">
          <Link href="/journal">Journal</Link>
          <Link href="/poems">Poems</Link>
          <Link href="/bucket-list">Bucket List</Link>
          <Link href="/poems/trash" prefetch={false}>Trash</Link>
        </nav>
      </header>
      {children}
    </main>
  );
}
