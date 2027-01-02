import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { requireRequestSession } from "@/lib/supabase";

export { getRequestSession as getJournalSession, requireRequestSession as requireJournalSession } from "@/lib/supabase";

export const entrySummaryColumns = "id, journal_date, title, status, mood, tags, favorite, archived_at";
export const entryColumns = `${entrySummaryColumns}, body, body_doc, revision, trashed_at, photo_purge_started_at` as const;
export const entryPageSize = 20;

export function parseJournalPage(value: string | string[] | undefined) {
  const page = typeof value === "string" ? Number(value) : 1;
  return Number.isInteger(page) && page > 0 && page <= 1_000_000 ? page : 1;
}

export async function requireJournalClient() {
  return (await requireRequestSession()).supabase;
}

export async function journalEntryWasDeleted(supabase: SupabaseClient, id: string) {
  const { data } = await supabase.from("journal_entry_deletions").select("entry_id").eq("entry_id", id).maybeSingle();
  return Boolean(data);
}

export async function journalTagSuggestions(supabase: SupabaseClient) {
  const { data } = await supabase.rpc("journal_tag_suggestions");
  return Array.isArray(data) ? data.flatMap((row) => typeof row?.tag === "string" ? [row.tag] : []) : [];
}

export function journalLoadError(code: string, fallback = "We couldn’t load your journal. Please try again.") {
  if (code === "PGRST205" || code === "42P01") {
    return "The journal database isn’t set up yet. Apply the journal migration in Supabase, then reload.";
  }
  if (code === "PGRST204" || code === "42703") {
    return "Apply the pending journal migrations in Supabase, then try again.";
  }
  return fallback;
}

export function journalHistoryError(code: string, fallback: string) {
  if (code === "PGRST202" || code === "PGRST205" || code === "42883" || code === "42P01") {
    return "Apply the journal revision history migration in Supabase, then try again.";
  }
  return journalLoadError(code, fallback);
}

export function journalOrganizationError(code: string, fallback: string) {
  if (code === "PGRST202" || code === "42883") {
    return "Apply the journal organization and search migration in Supabase, then try again.";
  }
  return journalLoadError(code, fallback);
}
