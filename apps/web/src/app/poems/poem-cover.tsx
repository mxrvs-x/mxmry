"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import styles from "../journal/journal.module.css";
import { journalPhotoLimit, journalPhotoTypes } from "../journal/photos";
import poemStyles from "./poems.module.css";

async function coverError(response: Response, fallback: string) {
  if (response.headers.get("content-type")?.includes("application/json")) {
    const { message } = await response.json();
    if (typeof message === "string") return message;
  }
  return fallback;
}

export function PoemCover({ id, editor }: {
  id: string;
  editor?: { disabled: boolean; onBusy: (busy: boolean) => void; onSaved: () => void };
}) {
  const url = `/poems/${id}/cover`;
  const [image, setImage] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let preview: string | undefined;
    async function load() {
      const response = await fetch(url, { signal: controller.signal });
      if (response.status === 204 || response.status === 404) {
        if (!controller.signal.aborted) {
          setImage(null);
          setLoadError("");
        }
        return;
      }
      if (!response.ok || response.redirected) {
        throw new Error(await coverError(response, "Couldn’t load the cover image."));
      }
      const blob = await response.blob();
      if (controller.signal.aborted) return;
      preview = URL.createObjectURL(blob);
      setImage(preview);
      setLoadError("");
    }
    load().catch((failure) => {
      if (!controller.signal.aborted) {
        setImage(null);
        setLoadError(failure.message);
      }
    });
    return () => {
      controller.abort();
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [url, refresh]);

  async function changeCover(file?: File) {
    if (!editor || editor.disabled || busy) return;
    setError("");
    setNotice("");
    if (file && file.size > journalPhotoLimit) {
      setError("Choose an image that is 4 MB or smaller.");
      return;
    }
    setBusy(true);
    editor.onBusy(true);
    try {
      const response = await fetch(url, { method: file ? "POST" : "DELETE", body: file });
      if (!response.ok || response.redirected) {
        throw new Error(await coverError(response, "Couldn’t change the cover image."));
      }
      if (!file) setImage(null);
      setRefresh((value) => value + 1);
      setNotice(file ? "Cover image saved." : "Cover image removed.");
      editor.onSaved();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Couldn’t change the cover image.");
    } finally {
      setBusy(false);
      editor.onBusy(false);
    }
  }

  if (!editor && !image && !loadError) return null;

  return (
    <div className={poemStyles.cover}>
      {image && <Image className={poemStyles.coverImage} src={image} alt="Poem cover" width={640} height={400} unoptimized />}
      {editor && (
        <div className={styles.field}>
          <label htmlFor="poem-cover">{image ? "Replace cover image" : "Add cover image"}</label>
          <input id="poem-cover" type="file" accept={journalPhotoTypes.join(",")} disabled={editor.disabled || busy}
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (file) void changeCover(file);
            }} />
          <small>JPEG, PNG, or WebP up to 4 MB</small>
          {image && (
            <button type="button" className={styles.secondaryButton} disabled={editor.disabled || busy}
              onClick={() => void changeCover()}>Remove cover image</button>
          )}
        </div>
      )}
      {busy && <p role="status">Saving cover…</p>}
      {notice && <p role="status">{notice}</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
      {loadError && (
        <p className="form-error" role="alert">
          {loadError} <button type="button" onClick={() => setRefresh((value) => value + 1)}>Reload cover</button>
        </p>
      )}
    </div>
  );
}
