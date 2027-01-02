export const journalFileBucket = "journal-files";
export const journalFileAccept = ".pdf,.txt";
const fileNamePattern = /^[a-z0-9_-]{1,100}\.(pdf|txt)$/i;

export function journalFileName(key: string) {
  return key.slice(37);
}

export function normalizeJournalFileName(name: string) {
  const extension = name.slice(name.lastIndexOf(".")).toLowerCase();
  if (extension !== ".pdf" && extension !== ".txt") return null;
  const base = name.slice(0, name.lastIndexOf(".")).replace(/[^a-z0-9_-]+/gi, "_").slice(0, 100);
  return `${base || "attachment"}${extension}`;
}

export function isJournalFileKey(key: string) {
  return /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}-/.test(key) && fileNamePattern.test(journalFileName(key));
}

export function journalFileUrl(entryId: string, key?: string, preview = false) {
  const base = `/journal/${entryId}/files`;
  return key ? `${base}?file=${encodeURIComponent(key)}${preview ? "&preview=1" : ""}` : base;
}
