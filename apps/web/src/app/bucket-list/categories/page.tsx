import { randomUUID } from "node:crypto";
import Link from "next/link";
import { Suspense } from "react";
import { requireRequestSession } from "@/lib/supabase";
import styles from "../../journal/journal.module.css";
import bucketStyles from "../bucket-list.module.css";
import { bucketLoadError, loadBucketCategories } from "../data";
import BucketListLoading from "../loading";
import { CategoryForm } from "./category-form";

export default function BucketCategoriesPage(props: PageProps<"/bucket-list/categories">) {
  return (
    <>
      <div className={styles.heading}>
        <h1>Bucket List categories</h1>
        <Link className={styles.backLink} href="/bucket-list">Back to Bucket List</Link>
      </div>
      <Suspense fallback={<BucketListLoading />}>
        <BucketCategories {...props} />
      </Suspense>
    </>
  );
}

async function BucketCategories({ searchParams }: PageProps<"/bucket-list/categories">) {
  const { supabase, account } = await requireRequestSession();
  const { saved } = await searchParams;
  const { categories, error } = await loadBucketCategories(supabase, account.id);
  if (error) return <p role="alert" className="form-error">{bucketLoadError(error.code, "Couldn’t load categories. Reload to try again.")}</p>;
  const newId = randomUUID();

  return (
    <>
      {saved === "1" && <p role="status">Category saved.</p>}
      <CategoryForm key={newId} target={{ id: newId, ownerId: account.id, revision: null }} />
      {categories.length > 0 ? (
        <ul className={bucketStyles.categoryList}>
          {categories.map((category) => (
            <li key={`${category.id}:${category.revision}`}>
              <CategoryForm target={{ id: category.id, ownerId: account.id, revision: category.revision }} initialName={category.name} />
            </li>
          ))}
        </ul>
      ) : <p>No categories yet.</p>}
    </>
  );
}
