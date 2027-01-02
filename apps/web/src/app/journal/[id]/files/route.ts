import { randomUUID } from "node:crypto";
import { isJournalFileKey, journalFileBucket, journalFileName, normalizeJournalFileName } from "../../files";
import { getPhotoEntry, journalPhotoPageSize, photoError, readPhotoUpload } from "../../photo-storage";

const pdfHeader = Buffer.from("%PDF-");

export async function GET(request: Request, { params }: RouteContext<"/journal/[id]/files">) {
  const { id } = await params;
  const query = new URL(request.url).searchParams;
  const key = query.get("file");
  if (key !== null && !isJournalFileKey(key)) return photoError("File not found.", 404);
  const storage = await getPhotoEntry(id, false, journalFileBucket);
  if (storage instanceof Response) return storage;

  if (key !== null) {
    const preview = query.get("preview") === "1";
    const name = journalFileName(key);
    if (preview && !name.toLowerCase().endsWith(".pdf")) {
      return photoError("Preview is available for PDF files.", 415);
    }
    const { data, error } = await storage.bucket.download(storage.path(key));
    if (error) return photoError("File unavailable.", 404);
    if (preview && !Buffer.from(await data.slice(0, pdfHeader.length).arrayBuffer()).equals(pdfHeader)) {
      return photoError("This file cannot be opened as a PDF.", 415);
    }
    return new Response(data, {
      headers: {
        "Content-Type": preview ? "application/pdf" : "application/octet-stream",
        "Content-Disposition": `${preview ? "inline" : "attachment"}; filename="${name}"`,
        "Content-Security-Policy": "frame-ancestors 'self'",
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  const files: string[] = [];
  for (let offset = 0; ; offset += journalPhotoPageSize) {
    const { data, error } = await storage.list(offset);
    if (error) return photoError("Couldn’t load files. Check that the journal file migration is applied and try again.", 503);
    files.push(...data.filter((item) => item.id && isJournalFileKey(item.name)).map((item) => item.name));
    if (data.length < journalPhotoPageSize) break;
  }
  return Response.json({ files }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request, { params }: RouteContext<"/journal/[id]/files">) {
  const url = new URL(request.url);
  if (request.headers.get("origin") !== url.origin) return photoError("Invalid request origin.", 403);
  const name = normalizeJournalFileName(url.searchParams.get("name") ?? "");
  if (!name) return photoError("Choose a PDF or plain-text file.", 415);
  const { id } = await params;
  const storage = await getPhotoEntry(id, true, journalFileBucket);
  if (storage instanceof Response) return storage;

  const bytes = await readPhotoUpload(request);
  if (!bytes) return photoError("Choose a file that is 4 MB or smaller.", 413);
  let contentType = "application/pdf";
  if (name.endsWith(".pdf")) {
    if (!bytes.subarray(0, pdfHeader.length).equals(pdfHeader)) return photoError("Choose a valid PDF.", 415);
  } else {
    try {
      new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      if (bytes.includes(0)) return photoError("Choose a UTF-8 plain-text file.", 415);
    } catch {
      return photoError("Choose a UTF-8 plain-text file.", 415);
    }
    contentType = "text/plain";
  }

  const fileId = `${randomUUID()}-${name}`;
  const { error } = await storage.bucket.upload(storage.path(fileId), bytes, { contentType });
  if (error) return photoError("Couldn’t upload this file. Try again.", 503);
  return Response.json({ fileId }, { status: 201 });
}

export async function DELETE(request: Request, { params }: RouteContext<"/journal/[id]/files">) {
  const url = new URL(request.url);
  if (request.headers.get("origin") !== url.origin) return photoError("Invalid request origin.", 403);
  const key = url.searchParams.get("file");
  if (!key || !isJournalFileKey(key)) return photoError("File not found.", 404);
  const { id } = await params;
  const storage = await getPhotoEntry(id, true, journalFileBucket);
  if (storage instanceof Response) return storage;

  const { error } = await storage.bucket.remove([storage.path(key)]);
  if (error) return photoError("Couldn’t remove this file. Try again.", 503);
  return new Response(null, { status: 204 });
}
