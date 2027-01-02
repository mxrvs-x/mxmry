import { randomUUID } from "node:crypto";
import Link from "next/link";
import { Suspense } from "react";
import { requireRequestSession } from "@/lib/supabase";
import { todayJournalDate } from "../../journal/dates";
import styles from "../../journal/journal.module.css";
import { bucketLoadError, loadBucketCategories } from "../data";
import { BucketItemForm } from "../item-form";
import BucketListLoading from "../loading";

export default function NewBucketItemPage() {
  return (
    <>
      <div className={styles.heading}>
        <h1>Add item</h1>
        <Link className={styles.backLink} href="/bucket-list">Back to Bucket List</Link>
      </div>
      <Suspense fallback={<BucketListLoading />}>
        <NewBucketItem />
      </Suspense>
    </>
  );
}

async function NewBucketItem() {
  const { supabase, account } = await requireRequestSession();
  const { categories, error } = await loadBucketCategories(supabase, account.id);
  if (error) return <p role="alert" className="form-error">{bucketLoadError(error.code, "Couldn’t load categories. Reload to try again.")}</p>;

  return <BucketItemForm target={{ id: randomUUID(), ownerId: account.id, revision: null }} categories={categories}
    initialFields={{
      title: "", category_id: "", description: "", motivation: "", notes: "", date_added: todayJournalDate(),
      target_date: "", completion_date: "", priority: "medium", status: "not_started",
    }} />;
}
