import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

export function poemCoverStorage(supabase: SupabaseClient, ownerId: string, id: string) {
  return {
    bucket: supabase.storage.from("poem-covers"),
    path: `${ownerId}/${id}/cover`,
  };
}
