import { sameJournalDocument, type JournalDocument } from "./document";
import type { JournalMood } from "./organization";

export const titleLimit = 200;
export const bodyLimit = 100_000;

export type DraftFields = {
  journal_date: string;
  title: string;
  body: string;
  document?: JournalDocument | null;
  mood?: JournalMood | null;
  tags?: string[];
  favorite?: boolean;
};

export type DraftSaveResult =
  | { type: "saved"; revision: number }
  | { type: "deleted" }
  | { type: "error" | "conflict"; message: string };

export function sameDraftFields(first: DraftFields, second: DraftFields) {
  return first.journal_date === second.journal_date && first.title === second.title &&
    first.body === second.body && sameJournalDocument(first.document, second.document) &&
    (first.mood ?? null) === (second.mood ?? null) &&
    (first.favorite ?? false) === (second.favorite ?? false) &&
    JSON.stringify(first.tags ?? []) === JSON.stringify(second.tags ?? []);
}

export function isEntryId(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

