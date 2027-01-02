"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { journalFileAccept, journalFileName, journalFileUrl } from "./files";
import { journalPhotoLimit, journalPhotoTypes, journalPhotoUrl } from "./photos";
import styles from "./journal.module.css";

type AttachmentEditor = {
  disabled: boolean;
  saveEntry: () => Promise<boolean | undefined>;
  onBusy: (busy: boolean) => void;
  onSaved: () => void;
};

async function attachmentResponse(response: Response) {
  const json = response.headers.get("content-type")?.includes("application/json") ? await response.json() : null;
  if (!response.ok || response.redirected) {
    throw new Error(json?.message ?? "Couldn’t access journal attachments. Try signing in again.");
  }
  return json;
}

export function JournalAttachments({ entryId, kind, saved = true, editor }: {
  entryId: string;
  kind: "photos" | "files";
  saved?: boolean;
  editor?: AttachmentEditor;
}) {
  const [items, setItems] = useState<string[]>([]);
  const [preview, setPreview] = useState<{ entryId: string; item: string } | null>(null);
  const [busy, setBusy] = useState<"upload" | "remove" | null>(null);
  const [message, setMessage] = useState("");
  const [notice, setNotice] = useState("");
  const [loadError, setLoadError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const isPhoto = kind === "photos";
  const noun = isPhoto ? "photo" : "file";
  const heading = isPhoto ? "Photos" : "Files";
  const itemUrl = isPhoto ? journalPhotoUrl : journalFileUrl;
  const url = itemUrl(entryId);

  useEffect(() => {
    if (!saved || busy) return;
    const controller = new AbortController();
    fetch(url, { signal: controller.signal })
      .then(attachmentResponse)
      .then((result) => {
        if (controller.signal.aborted) return;
        setItems(result[kind]);
        setLoadError("");
      })
      .catch((error) => {
        if (!controller.signal.aborted) setLoadError(error.message);
      });
    return () => controller.abort();
  }, [busy, kind, saved, url, refresh]);

  async function changeAttachment(operation: "upload" | "remove", fileOrId: File | string) {
    if (!editor || busy || editor.disabled) return;
    setMessage("");
    setNotice("");
    if (fileOrId instanceof File && fileOrId.size > journalPhotoLimit) {
      setMessage(`Choose a ${noun} that is 4 MB or smaller.`);
      return;
    }
    setBusy(operation);
    editor.onBusy(true);
    try {
      if (fileOrId instanceof File) {
        if (!saved && !(await editor.saveEntry())) {
          throw new Error(`Save the draft before adding a ${noun}.`);
        }
        const uploadUrl = isPhoto ? url : `${url}?name=${encodeURIComponent(fileOrId.name)}`;
        const result = await attachmentResponse(await fetch(uploadUrl, { method: "POST", body: fileOrId }));
        setItems((current) => [...current, isPhoto ? result.photoId : result.fileId]);
      } else {
        await attachmentResponse(await fetch(itemUrl(entryId, fileOrId), { method: "DELETE" }));
        setItems((current) => current.filter((item) => item !== fileOrId));
        setPreview((current) => current?.item === fileOrId ? null : current);
      }
      setNotice(`${isPhoto ? "Photo" : "File"} ${operation === "upload" ? "added" : "removed"} and saved.`);
      editor.onSaved();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : `Couldn’t change your ${kind}. Try again.`);
    } finally {
      editor.onBusy(false);
      setBusy(null);
    }
  }

  if (!editor && !items.length && !loadError) return null;

  return (
    <section className={styles.photos} aria-label={heading}>
      <h2>{heading}</h2>
      {editor && (
        <label className={styles.photoPicker}>
          Add a {noun}
          <input type="file" accept={isPhoto ? journalPhotoTypes.join(",") : journalFileAccept} disabled={editor.disabled || Boolean(busy)}
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (file) void changeAttachment("upload", file);
            }}
          />
          <small>{isPhoto ? "JPEG, PNG, or WebP" : "PDF or UTF-8 plain text"} up to 4 MB</small>
        </label>
      )}
      {busy && <p role="status">{busy === "upload" ? "Uploading" : "Removing"} {noun}…</p>}
      {message && <p className="form-error" role="alert">{message}</p>}
      {notice && <p role="status">{notice}</p>}
      {loadError && (
        <p className="form-error" role="alert">
          {loadError} <button type="button" onClick={() => setRefresh((value) => value + 1)}>Reload {kind}</button>
        </p>
      )}
      {items.length > 0 && (
        <ul className={isPhoto ? styles.photoGrid : styles.fileList}>
          {items.map((item, index) => {
            const href = itemUrl(entryId, item);
            const name = isPhoto ? `photo ${index + 1}` : journalFileName(item);
            const isPdf = !isPhoto && name.toLowerCase().endsWith(".pdf");
            const showPreview = isPdf && preview?.entryId === entryId && preview.item === item;
            return (
              <li key={item}>
                {isPhoto ? (
                  <a href={href} target="_blank" rel="noopener" aria-label={`Open journal ${name} in a new tab`}>
                    <Image src={href} alt={`Journal ${name}`} width={320} height={240} unoptimized />
                  </a>
                ) : (
                  <>
                    <span className={styles.fileName}>{name}</span>
                    {isPdf && (
                      <button type="button" className={styles.secondaryButton}
                        aria-label={`${showPreview ? "Close preview of" : "View PDF"} ${name}`} aria-expanded={showPreview}
                        onClick={() => setPreview(showPreview ? null : { entryId, item })}>
                        {showPreview ? "Close preview" : "View PDF"}
                      </button>
                    )}
                    <a href={href} download={name} aria-label={`Download ${name}`}>Download</a>
                  </>
                )}
                {editor && (
                  <button type="button" className={styles.secondaryButton}
                    aria-label={`Remove ${name}`} disabled={editor.disabled || Boolean(busy)}
                    onClick={() => void changeAttachment("remove", item)}>
                    Remove {noun}
                  </button>
                )}
                {showPreview && (
                  navigator.pdfViewerEnabled === false
                    ? <p className={styles.pdfPreview}>PDF preview is unavailable in this browser. Use Download to open the file.</p>
                    : <iframe className={styles.pdfPreview} title={`PDF preview of ${name}`}
                        src={journalFileUrl(entryId, item, true)} referrerPolicy="no-referrer" />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
