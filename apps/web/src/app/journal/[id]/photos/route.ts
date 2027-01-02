import { randomUUID } from "node:crypto";
import { isEntryId } from "../../draft";
import { getPhotoEntry, journalPhotoPageSize, journalPhotoType, photoError, readPhotoUpload } from "../../photo-storage";

export async function GET(_request: Request, { params }: RouteContext<"/journal/[id]/photos">) {
  const { id } = await params;
  const storage = await getPhotoEntry(id, false);
  if (storage instanceof Response) return storage;

  const photos: string[] = [];
  for (let offset = 0; ; offset += journalPhotoPageSize) {
    const { data, error } = await storage.list(offset);
    if (error) return photoError("Couldn’t load photos. Check that the journal photo migration is applied and try again.", 503);
    photos.push(...data.filter((item) => item.id && isEntryId(item.name)).map((item) => item.name));
    if (data.length < journalPhotoPageSize) break;
  }
  return Response.json({ photos }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request, { params }: RouteContext<"/journal/[id]/photos">) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return photoError("Invalid request origin.", 403);
  const { id } = await params;
  const storage = await getPhotoEntry(id, true);
  if (storage instanceof Response) return storage;

  const bytes = await readPhotoUpload(request);
  if (!bytes) return photoError("Choose a photo that is 4 MB or smaller.", 413);
  const contentType = journalPhotoType(bytes);
  if (!contentType) return photoError("Choose a JPEG, PNG, or WebP photo.", 415);

  const photoId = randomUUID();
  const { error } = await storage.bucket.upload(storage.path(photoId), bytes, { contentType });
  if (error) return photoError("Couldn’t upload this photo. Try again.", 503);
  return Response.json({ photoId }, { status: 201 });
}
