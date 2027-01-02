import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { BucketCategory, BucketItemFields } from "./item";

export const bucketItemFields = "title, category_id, description, motivation, notes, date_added, target_date, completion_date, priority, status";
const categoryRelation = "category:bucket_list_categories!bucket_list_items_own_category(name)";
export const bucketItemColumns = `id, revision, ${bucketItemFields}, ${categoryRelation}` as const;
export const bucketSummaryColumns = `id, title, status, priority, target_date, ${categoryRelation}` as const;

export type BucketItemRow = Omit<BucketItemFields, "category_id" | "description" | "motivation" | "notes" | "target_date" | "completion_date"> & {
  id: string;
  revision: number;
  category_id: string | null;
  description: string | null;
  motivation: string | null;
  notes: string | null;
  target_date: string | null;
  completion_date: string | null;
  category: { name: string } | null;
};

export type BucketSummary = Pick<BucketItemRow, "id" | "title" | "priority" | "status" | "target_date" | "category">;

export async function loadBucketCategories(supabase: SupabaseClient, ownerId: string) {
  const categories: BucketCategory[] = [];
  const batchSize = 200;
  for (let offset = 0; ; offset += batchSize) {
    const { data, error } = await supabase.from("bucket_list_categories").select("id, name, revision")
      .eq("owner_id", ownerId).order("id", { ascending: true }).range(offset, offset + batchSize - 1);
    if (error) return { error, categories: [] };
    categories.push(...data);
    if (data.length < batchSize) return {
      error: null,
      categories: categories.sort((first, second) => first.name.localeCompare(second.name)),
    };
  }
}

export function bucketLoadError(code: string, fallback: string) {
  if (code === "PGRST205" || code === "42P01" || code === "PGRST200") {
    return "Apply the Bucket List migration in Supabase, then reload.";
  }
  return fallback;
}
