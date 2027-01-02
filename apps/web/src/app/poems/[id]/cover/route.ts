import { randomUUID } from "node:crypto";
import { getRequestSession } from "@/lib/supabase";
import { isEntryId } from "../../../journal/draft";
import { journalPhotoType, photoError, readPhotoUpload } from "../../../journal/photo-storage";
import { poemCoverStorage } from "../../cover-storage";

async function coverAccess(id: string, edit = false) {
  const { supabase, account } = await getRequestSession({ writable: true });
  if (!account) return photoError("Sign in to access the poem cover.", 401);
  if (!isEntryId(id)) return photoError("Poem not found.", 404);
  const { data, error } = await supabase.from("poems").select("id, trashed_at")
    .eq("id", id).eq("owner_id", account.id).maybeSingle();
  if (error) return photoError("Couldn’t load the poem. Try again.", 503);
  if (!data) return photoError("Poem not found.", 404);
  if (edit && data.trashed_at) return photoError("Restore the poem before changing its cover.", 409);
  return poemCoverStorage(supabase, account.id, data.id);
}

export async function GET(_request: Request, { params }: RouteContext<"/poems/[id]/cover">) {
  const { id } = await params;
  const storage = await coverAccess(id);
  if (storage instanceof Response) return storage;
  const { data, error } = await storage.bucket.download(storage.path, { cacheNonce: randomUUID() }, { cache: "no-store" });
  if (error) {
    const code = "code" in error ? error.code : undefined;
    if (code === "NoSuchKey" || (code !== "NoSuchBucket" && (error.status === 404 || error.statusCode === "404"))) {
      return new Response(null, { status: 204, headers: { "Cache-Control": "private, no-store" } });
    }
    return photoError("Couldn’t load the cover image. Try again.", 503);
  }
  const type = journalPhotoType(new Uint8Array(await data.slice(0, 12).arrayBuffer()));
  if (!type) return photoError("Cover image unavailable.", 415);
  return new Response(data, { headers: {
    "Content-Type": type,
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  } });
}

export async function POST(request: Request, { params }: RouteContext<"/poems/[id]/cover">) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return photoError("Invalid request origin.", 403);
  const { id } = await params;
  const storage = await coverAccess(id, true);
  if (storage instanceof Response) return storage;
  const bytes = await readPhotoUpload(request);
  if (!bytes) return photoError("Choose an image that is 4 MB or smaller.", 413);
  const contentType = journalPhotoType(bytes);
  if (!contentType) return photoError("Choose a JPEG, PNG, or WebP image.", 415);

  const { error } = await storage.bucket.upload(storage.path, bytes, { contentType, upsert: true, cacheControl: "0" });
  if (error) return photoError("Couldn’t save the cover image. Try again.", 503);
  return new Response(null, { status: 204 });
}

export async function DELETE(request: Request, { params }: RouteContext<"/poems/[id]/cover">) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return photoError("Invalid request origin.", 403);
  const { id } = await params;
  const storage = await coverAccess(id, true);
  if (storage instanceof Response) return storage;
  const { error } = await storage.bucket.remove([storage.path]);
  if (error) return photoError("Couldn’t remove the cover image. Try again.", 503);
  return new Response(null, { status: 204 });
}
