// Resumable uploads for big files on weak connections.
// A file is cut into chunks (8 MB or more). Each chunk goes straight to the storage (Backblaze B2) using a signed link.
// If a chunk fails, only that chunk is retried. If the app closes, the server remembers which chunks arrived,
// so picking the same file again continues from there instead of starting over.
import { useSyncExternalStore } from "react";
import { filesApi, supabase } from "./supabase.js";
import { makeThumb } from "./thumbs.js";

const PARALLEL = 3;
const SIGN_BATCH = 20;
const RETRY_DELAYS = [2, 4, 8, 15, 30, 60]; // seconds

// ---------- tiny store so every screen sees live progress ----------
let jobs = {}; // key -> { key, fileId, submissionId, name, size, loaded, status: "starting"|"uploading"|"waiting"|"finishing"|"done"|"error", error }
const listeners = new Set();
function set(key, patch) {
  jobs = { ...jobs, [key]: { ...jobs[key], ...patch } };
  listeners.forEach((l) => l());
}
export function useUploads() {
  return useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), () => jobs);
}
export const activeCount = () => Object.values(jobs).filter((j) => !["done", "error"].includes(j.status)).length;

window.addEventListener("beforeunload", (e) => {
  if (activeCount()) { e.preventDefault(); e.returnValue = ""; }
});

// ---------- keep the screen on while uploading (phones pause background tabs) ----------
let wakeLock = null;
async function holdScreen() {
  try { if (!wakeLock && "wakeLock" in navigator) { wakeLock = await navigator.wakeLock.request("screen"); wakeLock.onrelease = () => { wakeLock = null; }; } } catch { /* not supported */ }
}
function releaseScreen() {
  if (!activeCount() && wakeLock) wakeLock.release().catch(() => {});
}
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && activeCount()) holdScreen(); });

const sleep = (s) => new Promise((r) => setTimeout(r, s * 1000));
const waitOnline = () => (navigator.onLine ? Promise.resolve() : new Promise((r) => window.addEventListener("online", r, { once: true })));

function putChunk(url, blob, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.upload.onprogress = (e) => onProgress(e.loaded);
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(Object.assign(new Error(`HTTP ${xhr.status}`), { status: xhr.status })));
    xhr.onerror = () => reject(new Error("network"));
    xhr.ontimeout = () => reject(new Error("timeout"));
    xhr.timeout = 10 * 60 * 1000;
    xhr.send(blob);
  });
}

async function run(key, file, row) {
  const total = Math.ceil(row.size_bytes / row.part_size);
  const partBytes = (n) => Math.min(row.part_size, row.size_bytes - (n - 1) * row.part_size);

  set(key, { status: "uploading", fileId: row.id });
  const { done, parts } = await filesApi("parts", { fileId: row.id });
  if (done) return;
  const finished = new Set(parts);
  let doneBytes = [...finished].reduce((s, n) => s + partBytes(n), 0);
  const inflight = {};
  const report = () => set(key, { loaded: doneBytes + Object.values(inflight).reduce((a, b) => a + b, 0) });
  report();

  const queue = [];
  for (let n = 1; n <= total; n++) if (!finished.has(n)) queue.push(n);
  const todo = [...queue]; // every part still to send, in order, for batch signing
  const urls = {};
  let signing = null;
  async function urlFor(n) {
    if (!urls[n]) {
      const batch = [n, ...todo.filter((x) => x !== n && !urls[x]).slice(0, SIGN_BATCH - 1)];
      signing ||= filesApi("sign", { fileId: row.id, parts: batch })
        .then((r) => Object.assign(urls, r.urls))
        .finally(() => { signing = null; });
      await signing;
      if (!urls[n]) return urlFor(n);
    }
    return urls[n];
  }

  async function worker() {
    while (queue.length) {
      const n = queue.shift();
      const blob = file.slice((n - 1) * row.part_size, (n - 1) * row.part_size + partBytes(n));
      for (let attempt = 0; ; attempt++) {
        try {
          await waitOnline();
          await putChunk(await urlFor(n), blob, (b) => { inflight[n] = b; report(); });
          delete inflight[n];
          doneBytes += partBytes(n);
          report();
          break;
        } catch (e) {
          delete inflight[n];
          report();
          if (e.status === 403) delete urls[n]; // signed link expired: get a fresh one
          if (attempt >= RETRY_DELAYS.length) throw new Error("Upload keeps failing. Check your connection, then tap Resume.");
          set(key, { status: "waiting" });
          await sleep(RETRY_DELAYS[attempt]);
          set(key, { status: "uploading" });
        }
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(PARALLEL, queue.length) }, worker));
}

async function track(key, file, rowPromise) {
  holdScreen();
  try {
    const row = await rowPromise;
    await run(key, file, row);
    set(key, { status: "finishing" });
    await filesApi("complete", { fileId: row.id });
    set(key, { status: "done", loaded: file.size });
  } catch (e) {
    set(key, { status: "error", error: e.message || "Upload failed" });
  } finally {
    releaseScreen();
  }
}

/** Start uploading new files for a report. */
export function startUploads(submissionId, files) {
  for (const file of files) {
    const key = `${submissionId}:${file.name}:${file.size}:${Math.random().toString(36).slice(2, 7)}`;
    set(key, { key, submissionId, name: file.name, size: file.size, loaded: 0, status: "starting", file });
    track(key, file, (async () => {
      const thumb = await makeThumb(file);
      const { file: row } = await filesApi("create", { submissionId, fileName: file.name, size: file.size, mime: file.type, thumb });
      return row;
    })());
  }
}

/** Continue an upload that stopped. The person must pick the same file again (browsers can't reopen files on their own). */
export function resumeUpload(row, file) {
  if (file.name !== row.file_name || file.size !== Number(row.size_bytes)) {
    throw new Error(`That's not the same file. Pick "${row.file_name}" (${Number(row.size_bytes).toLocaleString()} bytes).`);
  }
  const key = `resume:${row.id}`;
  if (jobs[key] && !["done", "error"].includes(jobs[key].status)) return;
  set(key, { key, submissionId: row.submission_id, fileId: row.id, name: file.name, size: file.size, loaded: 0, status: "starting", file, error: null });
  track(key, file, Promise.resolve(row));
}

/** Retry a job that errored in this session (the file is still in memory). */
export function retryJob(key) {
  const j = jobs[key];
  if (!j?.file) return;
  if (j.fileId) {
    set(key, { status: "starting", error: null });
    const row = supabase.from("submission_files").select("*").eq("id", j.fileId).single()
      .then(({ data, error }) => { if (error) throw error; return data; });
    track(key, j.file, row);
  } else {
    delete jobs[key];
    startUploads(j.submissionId, [j.file]);
  }
}

export function dismissJob(key) {
  const { [key]: _, ...rest } = jobs;
  jobs = rest;
  listeners.forEach((l) => l());
}
