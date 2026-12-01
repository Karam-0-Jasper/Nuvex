// File storage helpers. Works with any S3-compatible storage: Backblaze B2 (current) or Cloudflare R2.
// Files starting with "_" in api/ are not public routes on Vercel; this is shared code for files.js.
//
// Settings (Vercel environment variables):
//   STORAGE_ENDPOINT  Backblaze: the bucket's "S3 Endpoint" with https://, e.g. https://s3.eu-central-003.backblazeb2.com
//                     Cloudflare R2: https://<account id>.r2.cloudflarestorage.com
//   STORAGE_BUCKET    bucket name
//   STORAGE_KEY_ID    key ID       (Backblaze "keyID", R2 "Access Key ID")
//   STORAGE_SECRET    secret key   (Backblaze "applicationKey", R2 "Secret Access Key"). Server only, never in code.
//   STORAGE_REGION    optional; worked out from a Backblaze endpoint, "auto" for R2
import { AwsClient } from "aws4fetch";

const env = process.env;
const ENDPOINT = (env.STORAGE_ENDPOINT || "").replace(/\/$/, "");
const BUCKET = env.STORAGE_BUCKET;
const KEY_ID = env.STORAGE_KEY_ID;
const SECRET = env.STORAGE_SECRET;
const REGION = env.STORAGE_REGION || ENDPOINT.match(/s3\.([a-z0-9-]+)\.backblazeb2\.com/)?.[1] || "auto";

const MiB = 1024 * 1024;
export const MIN_PART = 8 * MiB; // small enough that a dropped connection on phone data only loses a few MB
const MAX_PARTS = 9000; // S3-style storage allows 10,000; keep headroom
export const MAX_FILE = Number(env.MAX_FILE_GB || 100) * 1024 * MiB;
const URL_TTL = 3600; // signed links work for 1 hour

export function storageConfigured() {
  return Boolean(ENDPOINT && BUCKET && KEY_ID && SECRET);
}

let client;
function aws() {
  client ||= new AwsClient({ accessKeyId: KEY_ID, secretAccessKey: SECRET, service: "s3", region: REGION });
  return client;
}

function objectUrl(key) {
  return new URL(`${ENDPOINT}/${BUCKET}/${key.split("/").map(encodeURIComponent).join("/")}`);
}

/** Larger files get larger parts so they never exceed the part limit. */
export function partSizeFor(size) {
  return Math.max(MIN_PART, Math.ceil(size / MAX_PARTS / MiB) * MiB);
}

const xmlText = (xml, tag) => xml.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`))?.[1];

async function call(url, init = {}) {
  const res = await aws().fetch(url.toString(), init);
  const text = await res.text();
  if (!res.ok) {
    const err = new Error(`Storage error ${res.status}: ${xmlText(text, "Code") || text.slice(0, 200)}`);
    err.status = res.status === 404 ? 404 : 502;
    err.code = xmlText(text, "Code");
    throw err;
  }
  return text;
}

export async function createUpload(key, contentType) {
  const url = objectUrl(key);
  url.search = "uploads";
  const xml = await call(url, { method: "POST", headers: contentType ? { "Content-Type": contentType } : {} });
  const uploadId = xmlText(xml, "UploadId");
  if (!uploadId) throw Object.assign(new Error("Storage did not return an upload id"), { status: 502 });
  return uploadId;
}

async function presign(url, method) {
  url.searchParams.set("X-Amz-Expires", String(URL_TTL));
  const signed = await aws().sign(new Request(url.toString(), { method }), { aws: { signQuery: true } });
  return signed.url;
}

export function signPart(key, uploadId, partNumber) {
  const url = objectUrl(key);
  url.searchParams.set("partNumber", String(partNumber));
  url.searchParams.set("uploadId", uploadId);
  return presign(url, "PUT");
}

/** Every part the storage has actually received: [{ n, etag, size }]. Follows pagination. */
export async function listParts(key, uploadId) {
  const parts = [];
  let marker = 0;
  for (;;) {
    const url = objectUrl(key);
    url.searchParams.set("uploadId", uploadId);
    url.searchParams.set("max-parts", "1000");
    if (marker) url.searchParams.set("part-number-marker", String(marker));
    const xml = await call(url);
    for (const [, p] of xml.matchAll(/<Part>([\s\S]*?)<\/Part>/g)) {
      parts.push({ n: Number(xmlText(p, "PartNumber")), etag: xmlText(p, "ETag"), size: Number(xmlText(p, "Size")) });
    }
    if (xmlText(xml, "IsTruncated") !== "true") break;
    marker = Number(xmlText(xml, "NextPartNumberMarker"));
    if (!marker) break;
  }
  return parts.sort((a, b) => a.n - b.n);
}

/** Stitch the parts into the final file. ETags come from storage itself (listParts), not from the browser. */
export async function completeUpload(key, uploadId, parts) {
  const url = objectUrl(key);
  url.searchParams.set("uploadId", uploadId);
  const body = `<CompleteMultipartUpload>${parts
    .map((p) => `<Part><PartNumber>${p.n}</PartNumber><ETag>${p.etag}</ETag></Part>`)
    .join("")}</CompleteMultipartUpload>`;
  const xml = await call(url, { method: "POST", headers: { "Content-Type": "application/xml" }, body });
  // S3 can answer 200 with an <Error> body for a failed complete
  if (xml.includes("<Error>")) throw Object.assign(new Error(`Storage error: ${xmlText(xml, "Code")}`), { status: 502 });
}

export async function abortUpload(key, uploadId) {
  const url = objectUrl(key);
  url.searchParams.set("uploadId", uploadId);
  try { await call(url, { method: "DELETE" }); } catch (e) { if (e.status !== 404) throw e; }
}

export async function deleteObject(key) {
  try { await call(objectUrl(key), { method: "DELETE" }); } catch (e) { if (e.status !== 404) throw e; }
}

/** A 1-hour link to view (inline) or download (attachment) a file. Supports seeking, so big videos stream. */
export function signDownload(key, fileName, inline) {
  const url = objectUrl(key);
  const ascii = fileName.replace(/[^\x20-\x7e]|["\\]/g, "_");
  url.searchParams.set(
    "response-content-disposition",
    `${inline ? "inline" : "attachment"}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
  );
  return presign(url, "GET");
}
