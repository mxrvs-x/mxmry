import type { Metadata } from "next";
import { Suspense } from "react";
import { EntryConfirmation } from "../../entry-confirmation";
import JournalLoading from "../../loading";

export const metadata: Metadata = { title: "Move journal entry to Trash | mxmry" };

export default function MoveJournalEntryPage({ params }: PageProps<"/journal/[id]/trash">) {
  return (
    <Suspense fallback={<JournalLoading />}>
      <EntryConfirmation params={params} operation="trash" />
    </Suspense>
  );
}

