import Link from "next/link";
import { Suspense } from "react";
import { requireRequestSession } from "@/lib/supabase";
import { entryPageSize, parseJournalPage } from "../journal/data";
import { formatJournalDate } from "../journal/dates";
import styles from "../journal/journal.module.css";
import { bucketLoadError, bucketSummaryColumns, type BucketSummary } from "./data";
import { bucketPriorities, bucketStatuses } from "./item";
import BucketListLoading from "./loading";

export default function BucketListPage({ searchParams }: PageProps<"/bucket-list">) {
  return (
    <>
      <div className={styles.heading}>
        <h1>Bucket List</h1>
        <Link className="primary-link" href="/bucket-list/new">Add item</Link>
      </div>
      <Suspense fallback={<BucketListLoading />}>
        <BucketItems searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function BucketItems({ searchParams }: Pick<PageProps<"/bucket-list">, "searchParams">) {
  const { supabase, account } = await requireRequestSession();
  const page = parseJournalPage((await searchParams).page);
  const start = (page - 1) * entryPageSize;
  const { data, error } = await supabase.from("bucket_list_items")
    .select(bucketSummaryColumns).eq("owner_id", account.id)
    .order("date_added", { ascending: false }).order("id", { ascending: false })
    .range(start, start + entryPageSize).overrideTypes<BucketSummary[], { merge: false }>();
  if (error) return <p role="alert" className="form-error">{bucketLoadError(error.code, "Couldn’t load your Bucket List. Reload to try again.")}</p>;
  const items = data?.slice(0, entryPageSize) ?? [];
  const hasNext = (data?.length ?? 0) > entryPageSize;

  return (
    <>
      {items.length > 0 ? (
        <ul className={styles.entries}>
          {items.map((item) => (
            <li key={item.id}>
              <Link href={`/bucket-list/${item.id}`} prefetch={false}>
                <strong>{item.title}</strong>
                <span className={styles.entryMeta}>
                  <span>{bucketStatuses[item.status]}</span>
                  {item.category && <span>{item.category.name}</span>}
                  <span>{bucketPriorities[item.priority]} priority</span>
                  {item.target_date && <span>Target <time dateTime={item.target_date}>{formatJournalDate(item.target_date)}</time></span>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : <p>{page === 1 ? "No items yet." : "No items on this page."}</p>}
      {(page > 1 || hasNext) && (
        <nav className={styles.actions} aria-label="Bucket List pages">
          {page > 1 && <Link href={`/bucket-list?page=${page - 1}`}>Previous page</Link>}
          {hasNext && <Link href={`/bucket-list?page=${page + 1}`}>Next page</Link>}
        </nav>
      )}
    </>
  );
}
