import type { Metadata } from "next";
import { Suspense } from "react";
import { JournalFolder } from "../journal-folder";
import JournalLoading from "../loading";

export const metadata: Metadata = { title: "Journal Archive | mxmry" };

export default function JournalArchivePage({ searchParams }: PageProps<"/journal/archive">) {
  return (
    <Suspense fallback={<JournalLoading />}>
      <JournalFolder folder="archive" searchParams={searchParams} />
    </Suspense>
  );
}
