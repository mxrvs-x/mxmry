"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getJournalSession, journalEntryWasDeleted, journalLoadError } from "./data";
import { isEntryId } from "./draft";
import { journalFileBucket } from "./files";
import { journalPhotoStorage } from "./photo-storage";

export type JournalStateAction = "trash" | "restore" | "archive" | "unarchive";

function revalidateJournalEntry(id: string) {
  revalidatePath("/journal");
  revalidatePath("/journal/calendar");
  revalidatePath("/journal/statistics");
  revalidatePath("/journal/trash");
  revalidatePath("/journal/archive");
  revalidatePath(`/journal/${id}`);
  revalidatePath(`/journal/${id}/history`);
}

function validTarget(id: string, expected: number) {
  return typeof id === "string" && isEntryId(id) &&
    Number.isInteger(expected) && expected >= 1 && expected <= 2_147_483_647;
}

export async function changeJournalState(
  ownerId: string,
  id: string,
  expected: number,
  operation: JournalStateAction,
): Promise<string | null> {
  const { supabase, account } = await getJournalSession({ writable: true });
  if (!account || account.id !== ownerId) return "Sign back in to change this entry.";
  if (
    !validTarget(id, expected) ||
    (operation !== "trash" && operation !== "restore" && operation !== "archive" && operation !== "unarchive")
  ) return "Open the entry again before trying this action.";

  const archiveOperation = operation === "archive" || operation === "unarchive";
  const target = { p_id: id, p_expected_revision: expected };
  const { data, error } = archiveOperation
    ? await supabase.rpc("set_journal_entry_archive", { ...target, p_archive: operation === "archive" })
    : await supabase.rpc("set_journal_entry_trash", { ...target, p_trash: operation === "trash" });
  if (error?.code === "PGRST202" || error?.code === "42883") {
    return archiveOperation
      ? "Apply the journal Archive migration in Supabase, then try again."
      : "Apply the journal Trash migration in Supabase, then try again.";
  }
  if (error) return journalLoadError(error.code, "We couldn’t change this entry. Please try again.");
  if (typeof data !== "number") return "This entry changed. Reload the page and try again.";

  revalidateJournalEntry(id);
  if (operation === "trash") redirect("/journal/trash");
  if (operation === "archive") redirect("/journal/archive");
  redirect(`/journal/${id}`);
}

export async function permanentlyDeleteJournalEntry(
  ownerId: string,
  id: string,
  expected: number,
  ...[, fields]: [string | null, FormData]
): Promise<string | null> {
  const { supabase, account } = await getJournalSession({ writable: true });
  if (!account || account.id !== ownerId) return "Sign back in to delete this entry.";
  if (!validTarget(id, expected)) return "Open the entry again before trying to delete it.";
  if (fields?.get("confirm") !== "yes") return "Confirm permanent deletion before continuing.";

  const { data: purgeRevision, error: purgeError } = await supabase.rpc("begin_journal_photo_purge", {
    p_id: id,
    p_expected_revision: expected,
  });
  if (purgeError?.code === "PGRST202" || purgeError?.code === "42883") {
    return "Apply the journal photo migration in Supabase, then try again.";
  }
  if (purgeError) return "Couldn’t start permanent deletion. Try again.";
  if (typeof purgeRevision !== "number") {
    if (await journalEntryWasDeleted(supabase, id)) {
      revalidateJournalEntry(id);
      redirect(`/journal/trash?deleted=${id}`);
    }
    return "This entry changed or is no longer in Trash. Reload the page before trying again.";
  }

  const cleanupError = "Couldn’t finish removing this entry’s attachments. Try permanent deletion again.";
  for (const bucket of ["journal-photos", journalFileBucket]) {
    const storage = journalPhotoStorage(supabase, account.id, id.toLowerCase(), bucket);
    let previousBatch: string | undefined;
    while (true) {
      const { data: objects, error } = await storage.list();
      if (error) return cleanupError;
      if (objects.length === 0) break;
      const paths = objects.map((object) => storage.path(object.name));
      const batch = paths.join("\n");
      if (batch === previousBatch) return cleanupError;
      previousBatch = batch;
      const removed = await storage.bucket.remove(paths);
      if (removed.error) return cleanupError;
    }
  }

  const { data, error } = await supabase.rpc("permanently_delete_journal_entry", {
    p_id: id,
    p_expected_revision: purgeRevision,
  });
  if (error?.code === "PGRST202" || error?.code === "42883") {
    return "Apply the journal permanent deletion migration in Supabase, then try again.";
  }
  if (error) return journalLoadError(error.code, "We couldn’t permanently delete this entry. Please try again.");
  if (data !== true) return "This entry changed or is no longer in Trash. Reload the page before trying again.";

  revalidateJournalEntry(id);
  redirect(`/journal/trash?deleted=${id}`);
}
