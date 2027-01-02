"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { formatJournalDate, isJournalDate } from "./dates";
import { recoveryEntryLink, recoverySnapshot, watchRecovery, type RecoverySummary } from "./recovery";
import styles from "./journal.module.css";

export function RecoveryList({ ownerId, excludeEntryId }: { ownerId: string; excludeEntryId?: string }) {
  const snapshot = useSyncExternalStore(watchRecovery, () => recoverySnapshot(ownerId, excludeEntryId), () => "[]");
  const copies: RecoverySummary[] = JSON.parse(snapshot);
  if (copies.length === 0) return null;

  return (
    <section className={styles.recoveryList} aria-label="Writing to recover">
      <h2>Writing to recover</h2>
      <ul className={styles.entries}>
        {copies.map((copy) => (
          <li key={copy.copyId}>
            <Link href={recoveryEntryLink(copy)} prefetch={false}>
              <strong>{copy.title.trim() || "Untitled entry"}</strong>
              <span className={styles.entryMeta}>
                {isJournalDate(copy.journal_date) ? formatJournalDate(copy.journal_date) : "Date needs attention"}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
