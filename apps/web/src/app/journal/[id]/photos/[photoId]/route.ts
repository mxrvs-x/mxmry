import { isEntryId } from "../../../draft";
import { getPhotoEntry, journalPhotoType, photoError } from "../../../photo-storage";

export async function GET(_request: Request, { params }: RouteContext<"/journal/[id]/photos/[photoId]">) {
  const { id, photoId } = await params;
  if (!isEntryId(photoId)) return photoError("Photo not found.", 404);
  const storage = await getPhotoEntry(id, false);
  if (storage instanceof Response) return storage;

  const { data, error } = await storage.bucket.download(storage.path(photoId));
  if (error) return photoError("Photo unavailable.", 404);
  const contentType = journalPhotoType(new Uint8Array(await data.slice(0, 12).arrayBuffer()));
  if (!contentType) return photoError("Photo unavailable.", 404);

  return new Response(data, {
    headers: {
      "Content-Type": contentType,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export async function DELETE(request: Request, { params }: RouteContext<"/journal/[id]/photos/[photoId]">) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return photoError("Invalid request origin.", 403);
  const { id, photoId } = await params;
  if (!isEntryId(photoId)) return photoError("Photo not found.", 404);
  const storage = await getPhotoEntry(id, true);
  if (storage instanceof Response) return storage;

  const { error } = await storage.bucket.remove([storage.path(photoId)]);
  if (error) return photoError("Couldn’t remove this photo. Try again.", 503);
  return new Response(null, { status: 204 });
}
