"use server";

import { revalidatePath } from "next/cache";
import { entryPageSize, getJournalSession, journalOrganizationError, parseJournalPage } from "./data";
import { isJournalDate } from "./dates";
import { isEntryId } from "./draft";
import { isJournalMood, journalTagLength, normalizeJournalTag } from "./organization";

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

export type JournalSearchCriteria = {
  text: string;
  mood: string;
  tag: string;
  status: string;
  favorite: boolean;
  period: string;
  month: string;
  year: string;
  from: string;
  through: string;
};

function searchDateRange({ period, month, year, from, through }: JournalSearchCriteria) {
  switch (period) {
    case "":
      return {};
    case "month": {
      const start = `${month}-01`;
      if (!isJournalDate(start)) return { error: "Enter a valid month in YYYY-MM format." };
      const end = new Date(`${start}T00:00:00Z`);
      end.setUTCMonth(end.getUTCMonth() + 1, 0);
      return { p_start_date: start, p_end_date: end.toISOString().slice(0, 10) };
    }
    case "year": {
      const start = `${year}-01-01`;
      if (!isJournalDate(start)) return { error: "Enter a four-digit year from 0001 to 9999." };
      return { p_start_date: start, p_end_date: `${year}-12-31` };
    }
    case "range":
      if (!isJournalDate(from) || !isJournalDate(through)) return { error: "Choose a valid start date and end date." };
      if (from > through) return { error: "The end date must be on or after the start date." };
      return { p_start_date: from, p_end_date: through };
    default:
      return { error: "Choose a valid date filter." };
  }
}
type SearchEntry = {
  id: string;
  journal_date: string;
  title: string | null;
  status: string;
  mood: string | null;
  tags: string[];
  favorite: boolean;
  archived: boolean;
};
export type JournalSearchResult = {
  entries: SearchEntry[];
  criteria: JournalSearchCriteria;
  page: number;
  hasNext: boolean;
  error?: string;
};

export async function searchJournal(
  ownerId: string,
  ...[, fields]: [JournalSearchResult | null, FormData]
): Promise<JournalSearchResult> {
  const input = (name: string) => {
    const value = fields.get(name);
    return typeof value === "string" ? value.trim() : "";
  };
  const page = parseJournalPage(input("page"));
  const criteria = {
    text: input("text"),
    mood: input("mood"),
    tag: normalizeJournalTag(input("tag")),
    status: input("status"),
    favorite: input("favorite") === "yes",
    period: input("period"),
    month: input("month"),
    year: input("year"),
    from: input("from"),
    through: input("through"),
  };
  const empty = { entries: [], criteria, page, hasNext: false };
  const { supabase, account } = await getJournalSession({ writable: true });
  if (!account || account.id !== ownerId) return { ...empty, error: "Sign back in to search the journal." };
  if (criteria.text.length > 160 || Array.from(criteria.tag).length > journalTagLength ||
    (criteria.mood && !isJournalMood(criteria.mood)) ||
    (criteria.status && criteria.status !== "draft" && criteria.status !== "completed")) {
    return { ...empty, error: "Check the search text and filters, then try again." };
  }

  const dateRange = searchDateRange(criteria);
  if (dateRange.error) return { ...empty, error: dateRange.error };

  const { data, error } = await supabase.rpc("search_journal_entries", {
    p_text: criteria.text || null,
    p_mood: criteria.mood || null,
    p_tag: criteria.tag || null,
    p_favorite_only: criteria.favorite,
    p_status: criteria.status || null,
    p_offset: (page - 1) * entryPageSize,
    ...(dateRange.p_start_date ? { p_start_date: dateRange.p_start_date, p_end_date: dateRange.p_end_date } : {}),
  });
  if (criteria.period && (error?.code === "PGRST202" || error?.code === "42883")) {
    return { ...empty, error: "Apply the journal search dates migration in Supabase, then try again." };
  }
  if (error) return { ...empty, error: journalOrganizationError(error.code, "We couldn’t search the journal. Please try again.") };
  const entries: SearchEntry[] = Array.isArray(data) ? data : [];
  return { entries: entries.slice(0, entryPageSize), criteria, page, hasNext: entries.length > entryPageSize };
}
