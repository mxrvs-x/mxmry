import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { getJournalSession } from "./data";
import { isEntryId } from "./draft";
import { journalPhotoLimit } from "./photos";

export const journalPhotoPageSize = 100;

export function journalPhotoStorage(supabase: SupabaseClient, ownerId: string, entryId: string, bucketId = "journal-photos") {
  const bucket = supabase.storage.from(bucketId);
  const folder = `${ownerId}/${entryId}`;
  return {
    bucket,
    path: (photoId: string) => `${folder}/${photoId}`,
    list: (offset = 0) => bucket.list(folder, {
      limit: journalPhotoPageSize,
      offset,
      sortBy: { column: "name", order: "asc" },
    }),
  };
}

export function photoError(message: string, status: number) {
  return Response.json({ message }, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function getPhotoEntry(entryId: string, editable: boolean, bucketId = "journal-photos") {
  const { supabase, account } = await getJournalSession({ writable: true });
  if (!account) return photoError("Sign in to access journal attachments.", 401);
  if (!isEntryId(entryId)) return photoError("Journal entry not found.", 404);

  const { data, error } = await supabase.from("journal_entries")
    .select("id, archived_at, trashed_at")
    .eq("id", entryId)
    .eq("owner_id", account.id)
    .maybeSingle();
  if (error) return photoError("Couldn’t load the journal entry. Try again.", 503);
  if (!data) return photoError("Journal entry not found.", 404);
  if (editable && (data.archived_at || data.trashed_at)) {
    return photoError("Restore this entry before changing its attachments.", 409);
  }
  return journalPhotoStorage(supabase, account.id, data.id, bucketId);
}

export async function readPhotoUpload(request: Request) {
  if (Number(request.headers.get("content-length")) > journalPhotoLimit) return null;
  const reader = request.body?.getReader();
  if (!reader) return null;

  const chunks = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > journalPhotoLimit) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks, size);
}

export function journalPhotoType(bytes: Uint8Array) {
  const header = Buffer.from(bytes.subarray(0, 12));
  if (header.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return "image/jpeg";
  if (header.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (header.toString("ascii", 0, 4) === "RIFF" && header.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  return null;
}
