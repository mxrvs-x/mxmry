"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getRequestSession } from "@/lib/supabase";
import type { FavoriteState } from "../favorite-toggle";
import { isJournalDate } from "../journal/dates";
import { isEntryId } from "../journal/draft";
import { isJournalMood, readJournalTags } from "../journal/organization";
import { poemCoverStorage } from "./cover-storage";
import { poemColumns, poemLoadError } from "./data";
import {
  poemBodyLimit, poemInspirationLimit, poemThemeLimit, poemTitleLimit, type PoemTarget, type PoemTrashOperation,
} from "./poem";

function validRevision(revision: number) {
  return Number.isInteger(revision) && revision >= 1 && revision < 2_147_483_647;
}

export async function savePoem(target: PoemTarget, _previous: string | null, form: FormData): Promise<string> {
  const { account, supabase } = await getRequestSession({ writable: true });
  if (!account || account.id !== target?.ownerId) return "Sign back in to save your poem.";
  const { id, revision } = target;
  if (typeof id !== "string" || !isEntryId(id) ||
    (revision !== null && !validRevision(revision))) {
    return "Reopen the poem before saving.";
  }

  if (!(form instanceof FormData)) return "Check the poem and try again.";
  const title = form.get("title");
  const date = form.get("date_written");
  const body = form.get("body");
  const inspiration = form.get("inspiration");
  const mood = form.get("mood");
  const theme = form.get("theme");
  const tags = readJournalTags(form.getAll("tags"));
  const intent = form.get("intent");
  if (typeof title !== "string" || typeof date !== "string" || typeof body !== "string" ||
    (intent !== "draft" && intent !== "complete" && intent !== "edit") ||
    (intent === "edit" && revision === null)) return "Check the poem and try again.";
  if (!isJournalDate(date)) return "Choose a valid date written.";
  if (typeof inspiration !== "string" || typeof theme !== "string" || (mood !== "" && !isJournalMood(mood)) || !tags) {
    return "Check the poem details and try again.";
  }
  if (Array.from(inspiration).length > poemInspirationLimit || Array.from(theme).length > poemThemeLimit) {
    return "Shorten the inspiration or theme before saving.";
  }
  // Form submission can turn LF into CRLF. Keep the same lines and spacing in storage.
  const verse = body.replace(/\r\n?/g, "\n");
  if (Array.from(title).length > poemTitleLimit || Array.from(verse).length > poemBodyLimit) {
    return "Shorten the title or poem before saving.";
  }
  if ([title, body, inspiration, theme, ...tags].some((value) => value.includes("\0"))) {
    return "Remove any null characters before saving.";
  }
  if (intent !== "draft" && !verse.trim()) {
    return intent === "edit" ? "A completed poem needs some writing." : "Write something before marking the poem complete.";
  }

  const values = {
    title: title.trim() || null,
    date_written: date,
    body: verse,
    status: intent === "draft" ? "draft" : "completed",
    inspiration: inspiration.replace(/\r\n?/g, "\n").trim() || null,
    mood: mood || null,
    theme: theme.trim() || null,
    tags,
  };
  const poems = supabase.from("poems");
  const { data, error } = revision === null
    ? await poems.insert({ id, ...values }).select("id").maybeSingle()
    : await poems.update(values).eq("id", id).eq("owner_id", account.id)
      .is("trashed_at", null).eq("status", intent === "edit" ? "completed" : "draft")
      .eq("revision", revision).select("id").maybeSingle();
  const saveError = "Couldn’t save the poem. Your writing is still in the editor.";
  if (error && error.code !== "23505") return poemLoadError(error.code, saveError);

  if (!data) {
    // A retry after a lost response can succeed if that exact save is already present.
    const { data: saved, error: readError } = await supabase.from("poems").select(poemColumns)
      .eq("id", id).eq("owner_id", account.id).maybeSingle();
    if (readError) return poemLoadError(readError.code, saveError);
    if (!saved || saved.trashed_at || saved.revision !== (revision ?? 0) + 1 ||
      saved.date_written !== values.date_written || saved.title !== values.title ||
      saved.body !== values.body || saved.status !== values.status || saved.inspiration !== values.inspiration ||
      saved.mood !== values.mood || saved.theme !== values.theme || JSON.stringify(saved.tags) !== JSON.stringify(tags)) {
      return "This poem changed elsewhere. Your writing is still in the editor.";
    }
  }

  revalidatePath("/poems");
  revalidatePath(`/poems/${id}`);
  redirect(`/poems/${id}${intent === "draft" ? "?saved=1" : ""}`);
}

export async function changePoemFavorite(
  ownerId: string, id: string, previous: FavoriteState, form: FormData,
): Promise<FavoriteState> {
  const { account, supabase } = await getRequestSession({ writable: true });
  if (!account || account.id !== ownerId) return { favorite: previous.favorite, error: "Sign back in to change favorites." };
  const value = form instanceof FormData ? form.get("favorite") : null;
  if (typeof id !== "string" || !isEntryId(id) || (value !== "yes" && value !== "no")) {
    return { favorite: previous.favorite, error: "Reopen the poem before changing its favorite status." };
  }

  const favorite = value === "yes";
  const fallback = "Couldn’t change this favorite. Please try again.";
  const { data, error } = await supabase.from("poems").update({ favorite })
    .eq("id", id).eq("owner_id", account.id).is("trashed_at", null)
    .neq("favorite", favorite).select("favorite").maybeSingle();
  if (error) return { favorite: previous.favorite, error: poemLoadError(error.code, fallback) };

  if (!data) {
    const { data: current, error: readError } = await supabase.from("poems").select("favorite")
      .eq("id", id).eq("owner_id", account.id).is("trashed_at", null).maybeSingle();
    if (readError || current?.favorite !== favorite) {
      return { favorite: current?.favorite ?? previous.favorite, error: fallback };
    }
  }

  revalidatePath("/poems");
  revalidatePath(`/poems/${id}`);
  return { favorite };
}

export async function changePoemTrash(
  ownerId: string, id: string, revision: number, operation: PoemTrashOperation,
  _previous: string | null, form: FormData,
): Promise<string> {
  const { account, supabase } = await getRequestSession({ writable: true });
  if (!account || account.id !== ownerId) return "Sign back in to change this poem.";
  if (typeof id !== "string" || !isEntryId(id) || !validRevision(revision) ||
    (operation !== "trash" && operation !== "restore" && operation !== "delete")) {
    return "Reopen the poem before trying again.";
  }
  if (operation === "delete" && (!(form instanceof FormData) || form.get("confirm") !== "yes")) {
    return "Confirm that you want to permanently delete this poem.";
  }

  let expected = revision;
  if (operation === "delete") {
    const { data: purge, error: purgeError } = await supabase.rpc("begin_poem_cover_purge", {
      p_id: id,
      p_expected_revision: revision,
    }).maybeSingle<{ purge_revision: number; remove_cover: boolean }>();
    if (purgeError?.code === "PGRST202" || purgeError?.code === "42883") {
      return "Apply the Poems Details and Covers migration in Supabase, then try again.";
    }
    if (purgeError) return "Couldn’t start permanent deletion. Please try again.";
    if (!purge) return "This poem changed elsewhere. Reopen it and try again.";
    expected = purge.purge_revision;
    if (purge.remove_cover) {
      const { bucket, path } = poemCoverStorage(supabase, account.id, id.toLowerCase());
      const { error } = await bucket.remove([path]);
      if (error) return "Couldn’t remove the cover image. Try permanent deletion again.";
    }
  }

  const { data, error } = await supabase.rpc("change_poem_trash", {
    p_id: id,
    p_expected_revision: expected,
    p_operation: operation,
  });
  if (error?.code === "PGRST202" || error?.code === "42883") {
    return "Apply the Poems Trash migration in Supabase, then try again.";
  }
  if (error) return operation === "delete"
    ? "Couldn’t finish permanent deletion. Please try again."
    : "Couldn’t change this poem. Please reopen it and try again.";
  if (data !== true) return "This poem changed elsewhere. Reopen it and try again.";

  revalidatePath("/poems");
  revalidatePath("/poems/trash");
  revalidatePath(`/poems/${id}`);
  if (operation === "restore") redirect(`/poems/${id}`);
  redirect(operation === "delete" ? "/poems/trash?deleted=1" : "/poems/trash");
}
