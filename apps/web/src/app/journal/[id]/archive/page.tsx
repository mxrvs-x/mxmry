import type { Metadata } from "next";
import { Suspense } from "react";
import { EntryConfirmation } from "../../entry-confirmation";
import JournalLoading from "../../loading";

export const metadata: Metadata = { title: "Archive journal entry | mxmry" };

export default function ArchiveJournalEntryPage({ params }: PageProps<"/journal/[id]/archive">) {
  return (
    <Suspense fallback={<JournalLoading />}>
      <EntryConfirmation params={params} operation="archive" />
    </Suspense>
  );
}
