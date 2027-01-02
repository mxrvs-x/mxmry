"use server";

import { getRequestSession } from "@/lib/supabase";
import { entryPageSize, parseJournalPage } from "../journal/data";
import { isJournalDate } from "../journal/dates";
import { isJournalMood, journalTagLength, normalizeJournalTag } from "../journal/organization";

export type WritingSearchCriteria = {
  kind: string;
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

function searchDateRange({ period, month, year, from, through }: WritingSearchCriteria) {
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
  kind: "journal" | "poem";
  id: string;
  written_on: string;
  title: string | null;
  status: string;
  mood: string | null;
  tags: string[];
  favorite: boolean;
  archived: boolean;
};
export type WritingSearchResult = {
  entries: SearchEntry[];
  criteria: WritingSearchCriteria;
  page: number;
  hasNext: boolean;
  error?: string;
};

export async function searchWriting(
  ownerId: string,
  ...[, fields]: [WritingSearchResult | null, FormData]
): Promise<WritingSearchResult> {
  const input = (name: string) => {
    const value = fields instanceof FormData ? fields.get(name) : null;
    return typeof value === "string" ? value.trim() : "";
  };
  const page = parseJournalPage(input("page"));
  const criteria = {
    kind: input("kind"),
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
  const { supabase, account } = await getRequestSession({ writable: true });
  if (!account || account.id !== ownerId) return { ...empty, error: "Sign back in to search your writing." };
  if (criteria.text.length > 160 || criteria.text.includes("\0") ||
    Array.from(criteria.tag).length > journalTagLength || criteria.tag.includes("\0") ||
    (criteria.kind && criteria.kind !== "journal" && criteria.kind !== "poem") ||
    (criteria.mood && !isJournalMood(criteria.mood)) ||
    (criteria.status && criteria.status !== "draft" && criteria.status !== "completed")) {
    return { ...empty, error: "Check the search text and filters, then try again." };
  }

  const dateRange = searchDateRange(criteria);
  if (dateRange.error) return { ...empty, error: dateRange.error };

  const { data, error } = await supabase.rpc("search_writing", {
    p_kind: criteria.kind || null,
    p_text: criteria.text || null,
    p_mood: criteria.mood || null,
    p_tag: criteria.tag || null,
    p_favorite_only: criteria.favorite,
    p_status: criteria.status || null,
    p_offset: (page - 1) * entryPageSize,
    p_start_date: dateRange.p_start_date ?? null,
    p_end_date: dateRange.p_end_date ?? null,
  });
  if (error?.code === "PGRST202" || error?.code === "42883") {
    return { ...empty, error: "Apply the unified writing search migration in Supabase, then try again." };
  }
  if (error) return { ...empty, error: "Couldn’t search your writing. Please try again." };
  const entries: SearchEntry[] = Array.isArray(data) ? data : [];
  return { entries: entries.slice(0, entryPageSize), criteria, page, hasNext: entries.length > entryPageSize };
}
