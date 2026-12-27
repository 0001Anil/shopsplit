"use client";

import { useEffect, useRef, useState } from "react";
import { maxImageBytes } from "../../lib/products/image-search";
import "./image-search.css";

async function prepare(file: File) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 10*1024*1024)
    throw new Error("Choose a JPEG, PNG or WebP image up to 10 MB.");
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) throw new Error("This image could not be opened. Try a different photo.");
  try {
    const canvas = document.createElement("canvas");
    for (const size of [1280, 960, 640]) {
      const scale = Math.min(1, size / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) break;
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/jpeg", .84));
      if (blob && blob.size <= maxImageBytes) return blob;
    }
    throw new Error("Try a smaller photo.");
  } finally {
    bitmap.close();
  }
}

export default function ImageSearch({ disabled, onSelect }: {
  disabled: boolean; onSelect: (title: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const request = useRef<AbortController | null>(null);
  const [photo, setPhoto] = useState<Blob>();
  const [preview, setPreview] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [matches, setMatches] = useState<string[]>([]);

  useEffect(() => {
    if (!photo) { setPreview(""); return; }
    const url = URL.createObjectURL(photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  function reset() {
    request.current?.abort();
    setPhoto(undefined);
    setMatches([]);
    setStatus("");
    setError("");
  }

  async function choose(file: File) {
    reset();
    const controller = request.current = new AbortController();
    setStatus("Preparing photo…");
    try {
      const image = await prepare(file);
      if (!controller.signal.aborted) setPhoto(image);
    } catch (e) {
      if (!controller.signal.aborted) setError(e instanceof Error ? e.message : "Try another photo.");
    } finally {
      if (!controller.signal.aborted) setStatus("");
    }
  }

  async function search() {
    if (!photo || status) return;
    const controller = request.current = new AbortController();
    setStatus("Finding similar products…");
    setError("");
    try {
      const response = await fetch("/api/image-search", { method: "POST", body: photo, signal: controller.signal });
      const data = await response.json() as { matches?: string[]; error?: string };
      if (controller.signal.aborted) return;
      if (!response.ok || !Array.isArray(data.matches)) { setError(data.error || "Image search unavailable."); return; }
      setMatches(data.matches);
      if (!data.matches.length) setError("No matches found. Try a closer photo of one product.");
    } catch {
      if (!controller.signal.aborted) setError("Could not reach image search. Please try again.");
    } finally {
      if (!controller.signal.aborted) setStatus("");
    }
  }

  return <>
    <button type="button" className="photo-trigger" disabled={disabled}
      aria-label="Search by image" title="Search by image" onClick={() => picker.current?.click()}>
      <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <path d="M4 7h3l2-3h6l2 3h3a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Z" />
        <circle cx="12" cy="13" r="4" />
      </svg>
    </button>
    <input hidden type="file" ref={picker} accept="image/jpeg,image/png,image/webp" onChange={event => {
      const file = event.target.files?.[0];
      event.target.value = "";
      if (!file) return;
      if (!dialog.current?.open) dialog.current?.showModal();
      void choose(file);
    }} />
    <dialog ref={dialog} className="photo-panel" aria-labelledby="photo-heading" onClose={reset}>
      <header><h2 id="photo-heading">Search by image</h2>
        <button type="button" className="photo-close" aria-label="Close image search" onClick={() => dialog.current?.close()}>×</button>
      </header>

      {preview && <img src={preview} alt="Selected product" />}
      {matches.length > 0 && <>
        <p>Choose a possible match to compare prices.</p>
        {matches.map(title => <button key={title} type="button" className="photo-match" onClick={() => {
          dialog.current?.close();
          onSelect(title);
        }}>{title}</button>)}
      </>}
      {status && <p role="status">{status}</p>}
      {error && <p role="alert">{error}</p>}
      <footer>
        <button type="button" disabled={!!status} onClick={() => picker.current?.click()}>
          {photo ? "Change photo" : "Choose photo"}
        </button>
        {photo && !matches.length && <button type="button" disabled={!!status} onClick={search}>Find matches</button>}
      </footer>
    </dialog>
  </>;
}
