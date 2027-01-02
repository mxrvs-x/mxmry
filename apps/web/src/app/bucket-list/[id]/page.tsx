import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireRequestSession } from "@/lib/supabase";
import { formatJournalDate } from "../../journal/dates";
import { isEntryId } from "../../journal/draft";
import styles from "../../journal/journal.module.css";
import bucketStyles from "../bucket-list.module.css";
import { bucketItemColumns, bucketLoadError, loadBucketCategories, type BucketItemRow } from "../data";
import { bucketPriorities, bucketStatuses } from "../item";
import { BucketItemForm } from "../item-form";
import BucketListLoading from "../loading";

export default function BucketItemPage(props: PageProps<"/bucket-list/[id]">) {
  return (
    <Suspense fallback={<BucketListLoading />}>
      <BucketItemContent {...props} />
    </Suspense>
  );
}

async function BucketItemContent({ params, searchParams }: PageProps<"/bucket-list/[id]">) {
  const { supabase, account } = await requireRequestSession();
  const [{ id }, { edit }] = await Promise.all([params, searchParams]);
  if (!isEntryId(id)) notFound();
  const { data: item, error } = await supabase.from("bucket_list_items").select(bucketItemColumns)
    .eq("id", id).eq("owner_id", account.id).maybeSingle().overrideTypes<BucketItemRow, { merge: false }>();
  if (error) return <p role="alert" className="form-error">{bucketLoadError(error.code, "Couldn’t load the item. Reload to try again.")}</p>;
  if (!item) notFound();

  const itemPath = `/bucket-list/${item.id}`;

  if (edit === "1") {
    const { categories, error: categoryError } = await loadBucketCategories(supabase, account.id);
    if (categoryError) return <p role="alert" className="form-error">{bucketLoadError(categoryError.code, "Couldn’t load categories. Reload to try again.")}</p>;
    return (
      <>
        <div className={styles.heading}>
          <h1>Edit item</h1>
          <Link className={styles.backLink} href={itemPath}>Back to item</Link>
        </div>
        <BucketItemForm key={`${item.id}:${item.revision}`}
          target={{ id: item.id, ownerId: account.id, revision: item.revision }} categories={categories}
          initialFields={{
            title: item.title, category_id: item.category_id ?? "", description: item.description ?? "",
            motivation: item.motivation ?? "", notes: item.notes ?? "", date_added: item.date_added,
            target_date: item.target_date ?? "", completion_date: item.completion_date ?? "",
            priority: item.priority, status: item.status,
          }} />
      </>
    );
  }

  return (
    <article>
      <div className={styles.heading}>
        <h1 className={bucketStyles.title}>{item.title}</h1>
        <Link className={styles.backLink} href="/bucket-list">Back to Bucket List</Link>
      </div>
      <dl className={bucketStyles.facts}>
        <div><dt>Status</dt><dd>{bucketStatuses[item.status]}</dd></div>
        <div><dt>Priority</dt><dd>{bucketPriorities[item.priority]}</dd></div>
        {item.category && <div><dt>Category</dt><dd>{item.category.name}</dd></div>}
        <div><dt>Date added</dt><dd><time dateTime={item.date_added}>{formatJournalDate(item.date_added)}</time></dd></div>
        {item.target_date && (
          <div><dt>Target date</dt><dd><time dateTime={item.target_date}>{formatJournalDate(item.target_date)}</time></dd></div>
        )}
        {item.completion_date && (
          <div><dt>Completion date</dt><dd><time dateTime={item.completion_date}>{formatJournalDate(item.completion_date)}</time></dd></div>
        )}
      </dl>
      {item.description && <section><h2>Description</h2><p className={bucketStyles.detailText}>{item.description}</p></section>}
      {item.motivation && <section><h2>Motivation</h2><p className={bucketStyles.detailText}>{item.motivation}</p></section>}
      {item.notes && <section><h2>Notes</h2><p className={bucketStyles.detailText}>{item.notes}</p></section>}
      <Link className="primary-link" href={`${itemPath}?edit=1`} prefetch={false}>Edit item</Link>
    </article>
  );
}
