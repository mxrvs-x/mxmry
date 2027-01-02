"use server";

import { revalidatePath } from "next/cache";
import { getJournalSession, journalOrganizationError } from "./data";
import { isEntryId } from "./draft";

type FavoriteState = { favorite: boolean; error?: string };

export async function changeJournalFavorite(
  ownerId: string,
  id: string,
  previous: FavoriteState,
  fields: FormData,
): Promise<FavoriteState> {
  const { supabase, account } = await getJournalSession({ writable: true });
  if (!account || account.id !== ownerId) return { favorite: previous.favorite, error: "Sign back in to change favorites." };

  const value = fields.get("favorite");
  if (typeof id !== "string" || !isEntryId(id) || (value !== "yes" && value !== "no")) {
    return { favorite: previous.favorite, error: "Reopen the entry and try again." };
  }
  const { data, error } = await supabase.rpc("set_journal_entry_favorite", { p_id: id, p_favorite: value === "yes" });
  if (error || typeof data !== "boolean") {
    const fallback = "We couldn’t change the favorite. Reopen the entry and try again.";
    return { favorite: previous.favorite, error: error ? journalOrganizationError(error.code, fallback) : fallback };
  }
  revalidatePath("/journal");
  revalidatePath(`/journal/${id}`);
  return { favorite: data };
}
