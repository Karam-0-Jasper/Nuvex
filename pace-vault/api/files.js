// Vercel serverless function: everything that touches stored files.
// POST /api/files { action, ... } with header "Authorization: Bearer <Supabase access token>".
//
// The browser never gets the storage password. It asks this route for short-lived signed links and sends
// file chunks straight to the storage (Backblaze B2), so big videos don't pass through Vercel (which caps request size).
// Who-may-see-what is checked by querying Supabase AS THE USER, so the database privacy rules apply here too.
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import {
  storageConfigured, partSizeFor, MAX_FILE, createUpload, signPart, listParts, completeUpload, abortUpload,
  deleteObject, signDownload,
} from "./_storage.js";

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fail = (status, message) => Object.assign(new Error(message), { status });

function safeName(name) {
  const cleaned = String(name || "file").normalize("NFKD").replace(/[^\w.\-]+/g, "_").replace(/_+/g, "_");
  return cleaned.slice(-120) || "file";
}

async function signIn(req) {
  const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!token) throw fail(401, "Please sign in again.");
  const db = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await db.auth.getUser(token);
  if (error || !data?.user) throw fail(401, "Please sign in again.");
  return { db, user: data.user };
}

/** A file row the user may see (RLS decides). With mine=true it must also be the user's own. */
async function getFile(db, user, fileId, mine) {
  if (!UUID.test(String(fileId))) throw fail(400, "Bad file id.");
  const { data, error } = await db.from("submission_files").select("*").eq("id", fileId).maybeSingle();
  if (error) throw fail(500, error.message);
  if (!data || (mine && data.owner_id !== user.id)) throw fail(404, "File not found.");
  return data;
}

const actions = {
  /** Start a new upload: makes the storage key and the database row. */
  async create({ db, user }, body) {
    const { submissionId, fileName, mime, thumb } = body;
    const size = Number(body.size);
    if (!UUID.test(String(submissionId))) throw fail(400, "Bad report id.");
    if (!Number.isSafeInteger(size) || size <= 0) throw fail(400, "Empty file.");
    if (size > MAX_FILE) throw fail(413, `Files can be up to ${Math.round(MAX_FILE / 1024 ** 3)} GB.`);
    const { data: sub } = await db.from("submissions").select("id, owner_id").eq("id", submissionId).maybeSingle();
    if (!sub || sub.owner_id !== user.id) throw fail(404, "Report not found.");

    const key = `${user.id}/${submissionId}/${randomUUID()}-${safeName(fileName)}`;
    const contentType = /^[\w.+-]+\/[\w.+-]+$/.test(mime || "") ? mime : "application/octet-stream";
    const uploadId = await createUpload(key, contentType);
    const row = {
      submission_id: submissionId, owner_id: user.id, object_key: key,
      file_name: String(fileName || "file").slice(0, 255), size_bytes: size, mime: contentType,
      upload_id: uploadId, part_size: partSizeFor(size),
      thumb: typeof thumb === "string" && thumb.startsWith("data:image/jpeg;base64,") && thumb.length < 200000 ? thumb : null,
    };
    const { data, error } = await db.from("submission_files").insert(row).select().single();
    if (error) { await abortUpload(key, uploadId).catch(() => {}); throw fail(400, error.message); }
    return { file: data };
  },

  /** Signed links for a batch of chunks. */
  async sign({ db, user }, { fileId, parts }) {
    const f = await getFile(db, user, fileId, true);
    if (f.status !== "uploading") throw fail(409, "This file is already uploaded.");
    const total = Math.ceil(f.size_bytes / f.part_size);
    const nums = [...new Set((parts || []).map(Number))].filter((n) => Number.isInteger(n) && n >= 1 && n <= total);
    if (!nums.length || nums.length > 50) throw fail(400, "Ask for 1–50 parts at a time.");
    const urls = {};
    for (const n of nums) urls[n] = await signPart(f.object_key, f.upload_id, n);
    return { urls };
  },

  /** Which chunks already arrived (used to resume). */
  async parts({ db, user }, { fileId }) {
    const f = await getFile(db, user, fileId, true);
    if (f.status !== "uploading") return { done: true, parts: [] };
    const parts = await listParts(f.object_key, f.upload_id);
    return { done: false, parts: parts.map((p) => p.n) };
  },

  /** All chunks are in: check them and join them into the final file. */
  async complete({ db, user }, { fileId }) {
    const f = await getFile(db, user, fileId, true);
    if (f.status === "ready") return { file: f };
    const total = Math.ceil(f.size_bytes / f.part_size);
    const parts = await listParts(f.object_key, f.upload_id);
    const bytes = parts.reduce((s, p) => s + p.size, 0);
    const contiguous = parts.length === total && parts.every((p, i) => p.n === i + 1);
    if (!contiguous || bytes !== Number(f.size_bytes)) {
      throw fail(409, `Upload incomplete: ${parts.length} of ${total} parts received.`);
    }
    await completeUpload(f.object_key, f.upload_id, parts);
    const { data, error } = await db.from("submission_files")
      .update({ status: "ready", upload_id: null }).eq("id", f.id).select().single();
    if (error) throw fail(500, error.message);
    return { file: data };
  },

  /** Cancel an unfinished upload. */
  async abort({ db, user }, { fileId }) {
    const f = await getFile(db, user, fileId, true);
    if (f.status !== "uploading") throw fail(409, "Finished files can't be cancelled.");
    await abortUpload(f.object_key, f.upload_id);
    const { error } = await db.from("submission_files").delete().eq("id", f.id);
    if (error) throw fail(500, error.message);
    return { ok: true };
  },

  /** A 1-hour link to view or download. Works for anyone the privacy rules let see the file. */
  async link({ db, user }, { fileId, inline }) {
    const f = await getFile(db, user, fileId, false);
    if (f.status !== "ready") throw fail(409, "This file hasn't finished uploading.");
    return { url: await signDownload(f.object_key, f.file_name, Boolean(inline)) };
  },

  /** Delete your own report (allowed within 24 hours of submitting) and its stored files. */
  async deleteReport({ db, user }, { submissionId }) {
    if (!UUID.test(String(submissionId))) throw fail(400, "Bad report id.");
    const { data: sub } = await db.from("submissions").select("id, owner_id, created_at").eq("id", submissionId).maybeSingle();
    if (!sub || sub.owner_id !== user.id) throw fail(404, "Report not found.");
    if (Date.now() - new Date(sub.created_at).getTime() > 24 * 3600 * 1000) {
      throw fail(403, "Reports can only be deleted within 24 hours of submitting. Ask Jac if something is wrong.");
    }
    const { data: files } = await db.from("submission_files").select("*").eq("submission_id", submissionId);
    for (const f of files || []) {
      if (f.status === "uploading") await abortUpload(f.object_key, f.upload_id);
      else await deleteObject(f.object_key);
    }
    const { error, count } = await db.from("submissions").delete({ count: "exact" }).eq("id", submissionId);
    if (error || !count) throw fail(500, error?.message || "Could not delete the report.");
    return { ok: true };
  },
};

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) return res.status(503).json({ error: "Database is not configured." });
  if (!storageConfigured()) return res.status(503).json({ error: "File storage is not configured yet." });
  let body;
  try { body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {}; }
  catch { return res.status(400).json({ error: "Invalid JSON" }); }
  const run = Object.hasOwn(actions, body.action) ? actions[body.action] : null;
  if (!run) return res.status(400).json({ error: "Unknown action" });
  try {
    const auth = await signIn(req);
    return res.status(200).json(await run(auth, body));
  } catch (e) {
    const status = e.status || 500;
    if (status >= 500) console.error(`files.${body.action}:`, e);
    return res.status(status).json({ error: status >= 500 && !e.message.startsWith("Storage") ? "Something went wrong. Try again." : e.message });
  }
}
