"use server";

import { getJournalSession, journalEntryWasDeleted, journalOrganizationError } from "./data";
import { isJournalDate } from "./dates";
import { documentByteLimit, journalDocumentText, readJournalDocument } from "./document";
import { bodyLimit, isEntryId, titleLimit, type DraftFields, type DraftSaveResult } from "./draft";
import { isJournalMood, readJournalTags } from "./organization";

export async function saveJournalEntry(
  ownerId: string,
  id: string,
  revision: number | null,
  fields: DraftFields,
  mode: "auto" | "save" | "complete" | "edit",
): Promise<DraftSaveResult> {
  const { supabase, account } = await getJournalSession({ writable: true });
  if (!account || account.id !== ownerId) {
    return { type: "error", message: "Sign back in to this account to save your writing." };
  }

  if (
    typeof id !== "string" || !isEntryId(id) ||
    (revision !== null && (!Number.isInteger(revision) || revision < 1 || revision > 2_147_483_647)) ||
    typeof fields?.journal_date !== "string" ||
    typeof fields.title !== "string" ||
    typeof fields.body !== "string" ||
    (mode !== "auto" && mode !== "save" && mode !== "complete" && mode !== "edit")
  ) {
    return { type: "error", message: "We couldn’t read the draft. Please try again." };
  }

  const { journal_date, title } = fields;
  if (!isJournalDate(journal_date)) {
    return { type: "error", message: "Enter a valid journal date." };
  }
  const document = readJournalDocument(fields.document);
  if (fields.document != null && !document) {
    return { type: "error", message: "Some formatting couldn’t be saved. Simplify the entry and try again." };
  }
  const body = document ? journalDocumentText(document) : fields.body;
  if (title.length > titleLimit || body.length > bodyLimit) {
    return { type: "error", message: "Shorten the title or entry and try saving again." };
  }
  if (document && new TextEncoder().encode(JSON.stringify(document)).byteLength > documentByteLimit) {
    return { type: "error", message: "This entry has too much formatting to save. Simplify it and try again." };
  }
  if (mode === "complete" && !body.trim()) {
    return { type: "error", message: "Write something in the entry before marking it complete." };
  }
  if (mode === "edit" && !body.trim()) {
    return { type: "error", message: "A completed entry needs some writing." };
  }

  const mood = fields.mood ?? null;
  const favorite = fields.favorite ?? false;
  const tags = readJournalTags(fields.tags ?? []);
  if ((mood !== null && !isJournalMood(mood)) || typeof favorite !== "boolean" || !tags) {
    return { type: "error", message: "Check the entry’s mood and tags, then try saving again." };
  }

  const { data, error } = await supabase.rpc("save_journal_entry_details", {
    p_id: id,
    p_expected_revision: revision,
    p_journal_date: journal_date,
    p_title: title.trim() || null,
    p_body: body,
    p_body_doc: document,
    p_mood: mood,
    p_tags: tags,
    p_favorite: favorite,
    p_mode: mode,
  });
  if (!error && typeof data === "number") return { type: "saved", revision: data };
  if ((!error || error.code === "P0001") && await journalEntryWasDeleted(supabase, id)) {
    return { type: "deleted" };
  }
  if (error) {
    const fallback = "We couldn’t save your entry. Your changes are still here. Please try again.";
    return { type: "error", message: journalOrganizationError(error.code, fallback) };
  }
  return { type: "conflict", message: "This entry changed elsewhere. Your edits are still here." };
}
