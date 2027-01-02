"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getRequestSession } from "@/lib/supabase";
import { isJournalDate } from "../journal/dates";
import { isEntryId } from "../journal/draft";
import { bucketItemFields, bucketLoadError } from "./data";
import { bucketCategoryLimit, bucketTitleLimit, isBucketPriority, isBucketStatus, type BucketTarget } from "./item";

function validTarget(target: BucketTarget) {
  return typeof target.id === "string" && isEntryId(target.id) && (target.revision === null ||
    (Number.isInteger(target.revision) && target.revision >= 1 && target.revision < 2_147_483_647));
}

export async function saveBucketItem(target: BucketTarget, _previous: string | null, fields: FormData): Promise<string> {
  const { supabase, account } = await getRequestSession({ writable: true });
  if (!account || account.id !== target?.ownerId) return "Sign back in to save this item.";
  if (!validTarget(target) || !(fields instanceof FormData)) return "Reopen the item before trying to save it.";
  const { id, revision } = target;
  const input = (name: string) => {
    const value = fields.get(name);
    return typeof value === "string" ? value.replace(/\r\n?/g, "\n").trim() : "";
  };
  const title = input("title");
  const category = input("category_id");
  const description = input("description");
  const motivation = input("motivation");
  const notes = input("notes");
  const dateAdded = input("date_added");
  const targetDate = input("target_date");
  const completionDate = input("completion_date");
  const priority = input("priority");
  const status = input("status");

  if (!title || Array.from(title).length > bucketTitleLimit) return "Enter a title up to 200 characters.";
  if ([title, description, motivation, notes].some((value) => value.includes("\0"))) {
    return "Remove any null characters before saving.";
  }
  if (category && !isEntryId(category)) return "Choose a valid category.";
  if (!isBucketPriority(priority) || !isBucketStatus(status)) return "Choose a valid priority and status.";
  if (!isJournalDate(dateAdded) || (targetDate && !isJournalDate(targetDate)) ||
    (completionDate && !isJournalDate(completionDate))) return "Check the dates and try again.";
  if (status === "completed" && !completionDate) return "Choose a completion date for this item.";

  const values = {
    title, category_id: category || null, description: description || null, motivation: motivation || null,
    notes: notes || null, date_added: dateAdded, target_date: targetDate || null,
    completion_date: completionDate || null, priority, status,
  };
  const items = supabase.from("bucket_list_items");
  const { data, error } = revision === null
    ? await items.insert({ id, ...values }).select("id").maybeSingle()
    : await items.update(values).eq("id", id).eq("owner_id", account.id).eq("revision", revision).select("id").maybeSingle();
  const fallback = "Couldn’t save the item. Your changes are still in the form.";
  if (error?.code === "23503") return "That category is no longer available. Choose another category or leave it blank.";
  if (error && error.code !== "23505") return bucketLoadError(error.code, fallback);

  if (!data) {
    const { data: saved, error: readError } = await supabase.from("bucket_list_items")
      .select(`revision, ${bucketItemFields}`).eq("id", id).eq("owner_id", account.id).maybeSingle();
    if (readError) return bucketLoadError(readError.code, fallback);
    if (!saved || saved.revision !== (revision ?? 0) + 1 ||
      (Object.keys(values) as (keyof typeof values)[]).some((key) => saved[key] !== values[key])) {
      return "This item changed elsewhere. Your changes are still in the form.";
    }
  }

  revalidatePath("/bucket-list");
  revalidatePath(`/bucket-list/${id}`);
  redirect(`/bucket-list/${id}`);
}

export async function saveBucketCategory(target: BucketTarget, _previous: string | null, fields: FormData): Promise<string> {
  const { supabase, account } = await getRequestSession({ writable: true });
  if (!account || account.id !== target?.ownerId) return "Sign back in to save this category.";
  if (!validTarget(target) || !(fields instanceof FormData)) return "Reopen categories before trying to save.";
  const { id, revision } = target;
  const rawName = fields.get("name");
  const name = typeof rawName === "string" ? rawName.trim() : "";
  if (!name || name.includes("\0") || Array.from(name).length > bucketCategoryLimit) {
    return "Enter a category name up to 80 characters.";
  }

  const categories = supabase.from("bucket_list_categories");
  const { data, error } = revision === null
    ? await categories.insert({ id, name }).select("id").maybeSingle()
    : await categories.update({ name }).eq("id", id).eq("owner_id", account.id)
      .eq("revision", revision).select("id").maybeSingle();
  const fallback = "Couldn’t save the category. Your changes are still in the form.";
  if (error && error.code !== "23505") return bucketLoadError(error.code, fallback);

  if (!data) {
    const { data: saved, error: readError } = await supabase.from("bucket_list_categories")
      .select("revision, name").eq("id", id).eq("owner_id", account.id).maybeSingle();
    if (readError) return bucketLoadError(readError.code, fallback);
    if (!saved || saved.revision !== (revision ?? 0) + 1 || saved.name !== name) {
      return error?.code === "23505" ? "A category with that name already exists." : "This category changed elsewhere. Reopen it and try again.";
    }
  }

  revalidatePath("/bucket-list", "layout");
  redirect("/bucket-list/categories?saved=1");
}
