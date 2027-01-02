import type { Metadata } from "next";
import Link from "next/link";
import styles from "../journal/journal.module.css";

export const metadata: Metadata = { title: "Bucket List | mxmry" };

export default function BucketListLayout({ children }: LayoutProps<"/bucket-list">) {
  return (
    <main className={styles.shell}>
      <header className={styles.header}>
        <Link className="wordmark" href="/" aria-label="mxmry home">mxmry</Link>
        <nav className={styles.navigation} aria-label="Bucket List navigation">
          <Link href="/journal">Journal</Link>
          <Link href="/poems">Poems</Link>
          <Link href="/bucket-list">Bucket List</Link>
          <Link href="/bucket-list/categories" prefetch={false}>Categories</Link>
        </nav>
      </header>
      {children}
    </main>
  );
}
