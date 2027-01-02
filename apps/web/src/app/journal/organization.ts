export const journalMoods = {
  happy: "Happy",
  calm: "Calm",
  grateful: "Grateful",
  hopeful: "Hopeful",
  neutral: "Neutral",
  tired: "Tired",
  sad: "Sad",
  anxious: "Anxious",
  frustrated: "Frustrated",
};

export type JournalMood = keyof typeof journalMoods;
export const journalTagLimit = 12;
export const journalTagLength = 40;

export function isJournalMood(value: unknown): value is JournalMood {
  return typeof value === "string" && Object.hasOwn(journalMoods, value);
}

export function normalizeJournalTag(value: string) {
  return value.normalize("NFC").trim().replace(/^#/, "").trim().replace(/\s+/gu, " ").toLowerCase();
}

export function readJournalTags(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.length > journalTagLimit || value.some((tag) => typeof tag !== "string")) return null;
  const tags = value.map(normalizeJournalTag);
  if (tags.some((tag) => !tag || Array.from(tag).length > journalTagLength)) return null;
  return [...new Set(tags)].sort();
}
