export const journalPhotoTypes = ["image/jpeg", "image/png", "image/webp"] as const;
export const journalPhotoLimit = 4 * 1024 * 1024;

export function journalPhotoUrl(entryId: string, photoId?: string) {
  const base = `/journal/${entryId}/photos`;
  return photoId ? `${base}/${photoId}` : base;
}
