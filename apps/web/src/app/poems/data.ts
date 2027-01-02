import "server-only";

export const poemSummaryColumns = "id, title, date_written, status, favorite";
export const poemColumns = `${poemSummaryColumns}, body, revision, trashed_at, inspiration, mood, theme, tags, cover_purge_started_at` as const;

export function poemLoadError(code: string, fallback: string) {
  if (code === "PGRST205" || code === "42P01") {
    return "Apply the Poems migration in Supabase, then reload.";
  }
  if (code === "PGRST204" || code === "42703") {
    return "Apply the pending Poems migrations in Supabase, then reload.";
  }
  return fallback;
}
