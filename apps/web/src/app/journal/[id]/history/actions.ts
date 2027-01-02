"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getJournalSession, journalHistoryError } from "../../data";
import { isEntryId } from "../../draft";

export async function restoreJournalVersion(
  ownerId: string,
  id: string,
  version: number,
  expected: number,
): Promise<string | null> {
  const { supabase, account } = await getJournalSession({ writable: true });
  if (!account || account.id !== ownerId) return "Sign back in to restore a version.";
  if (
    typeof id !== "string" || !isEntryId(id) ||
    !Number.isInteger(version) || !Number.isInteger(expected) ||
    version < 1 || expected < 1 || version >= expected || expected > 2_147_483_647
  ) return "Choose an earlier revision to restore.";

  const { data, error } = await supabase.rpc("restore_journal_version", {
    p_id: id,
    p_version: version,
    p_expected_revision: expected,
  });
  if (error) return journalHistoryError(error.code, "We couldn’t restore this revision. Please try again.");
  if (typeof data !== "number") {
    return "The entry changed after you opened History, or this revision is unavailable. Reload before trying again.";
  }

  revalidatePath("/journal");
  revalidatePath("/journal/calendar");
  revalidatePath("/journal/statistics");
  revalidatePath(`/journal/${id}`);
  revalidatePath(`/journal/${id}/history`);
  redirect(`/journal/${id}`);
}
