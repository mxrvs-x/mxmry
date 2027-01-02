import type { Metadata } from "next";
import { Suspense } from "react";
import { EntryConfirmation } from "../../entry-confirmation";
import JournalLoading from "../../loading";

export const metadata: Metadata = { title: "Permanently delete journal entry | mxmry" };

export default function DeleteJournalEntryPage({ params }: PageProps<"/journal/[id]/delete">) {
  return (
    <Suspense fallback={<JournalLoading />}>
      <EntryConfirmation params={params} operation="delete" />
    </Suspense>
  );
}
