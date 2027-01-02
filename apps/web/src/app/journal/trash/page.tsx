import type { Metadata } from "next";
import { Suspense } from "react";
import { JournalFolder } from "../journal-folder";
import JournalLoading from "../loading";

export const metadata: Metadata = { title: "Journal Trash | mxmry" };

export default function JournalTrashPage(props: PageProps<"/journal/trash">) {
  return (
    <Suspense fallback={<JournalLoading />}>
      <JournalFolder folder="trash" searchParams={props.searchParams} />
    </Suspense>
  );
}

