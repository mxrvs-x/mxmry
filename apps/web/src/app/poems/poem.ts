import type { JournalMood } from "../journal/organization";

export const poemTitleLimit = 200;
export const poemBodyLimit = 100_000;
export const poemInspirationLimit = 2_000;
export const poemThemeLimit = 120;

export type PoemFields = {
  title: string;
  date_written: string;
  body: string;
  inspiration: string;
  mood: JournalMood | null;
  theme: string;
  tags: string[];
};

export type PoemTarget = {
  id: string;
  ownerId: string;
  revision: number | null;
};

export type PoemTrashOperation = "trash" | "restore" | "delete";
