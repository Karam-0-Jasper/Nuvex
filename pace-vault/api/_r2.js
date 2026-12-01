// Cloudflare R2 helpers (R2 speaks the same language as Amazon S3).
// Files starting with "_" in api/ are not public routes on Vercel; this is shared code for files.js.
// Needs R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET. R2_ENDPOINT is only for local testing.
import { AwsClient } from "aws4fetch";

const MiB = 1024 * 1024;
export const MIN_PART = 8 * MiB; // small enough that a dropped connection on phone data only loses a few MB
const MAX_PARTS = 9000; // R2/S3 allow 10,000; keep headroom
export const MAX_FILE = Number(process.env.MAX_FILE_GB || 100) * 1024 * MiB;
const URL_TTL = 3600; // signed links work for 1 hour

export function r2Configured() {
  return Boolean(process.env.R2_ACCESS_KEY_ID && process.env.R2_SECRET_ACCESS_KEY && process.env.R2_BUCKET &&
    (process.env.R2_ACCOUNT_ID || process.env.R2_ENDPOINT));
}

let client;
function aws() {
  client ||= new AwsClient({
    accessKeyId: process.env.R2_ACCESS_KEY_ID,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
    service: "s3",
    region: "auto",
  });
  return client;
}

function objectUrl(key) {
  const base = process.env.R2_ENDPOINT || `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`;
  return new URL(`${base.replace(/\/$/, "")}/${process.env.R2_BUCKET}/${key.split("/").map(encodeURIComponent).join("/")}`);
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
