// Vercel serverless function: a photo of a class list → the names on it.
// POST /api/names { image: "<base64 JPEG>" } with "Authorization: Bearer <Supabase access token>".
// Only someone who may add students at a school can use it. The photo is sent to Claude to be read and is not stored here.
// Without ANTHROPIC_API_KEY it answers 503 and the app reads the photo on the phone instead (src/names.jsx).
import Anthropic from "@anthropic-ai/sdk";
import { createClient } from "@supabase/supabase-js";

const MODEL = "claude-opus-5-6";
// If a safety check wrongly declines a photo, the API tries again on the model Anthropic recommends for that.
const BETAS = ["server-side-fallback-2026-07-01"];
const URL_ = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const KEY = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;
const MAX = 3_000_000; // base64 characters, about 2 MB of picture

const PROMPT = `This is a photo of a class list from a school in Liberia, printed or handwritten.
Write out every student's full name, in the order on the page, exactly as spelled there.
Leave out line numbers, student numbers, marks, headings, dates, and the names of teachers or the school.
If a name can't be read with confidence, give your best reading and add " ?" after it. If the photo shows no list of names, return an empty list.`;
const SCHEMA = { type: "object", properties: { names: { type: "array", items: { type: "string" } } }, required: ["names"], additionalProperties: false };

export default async function handler(req, res) {
  const no = (status, error) => res.status(status).json({ error });
  if (req.method !== "POST") return no(405, "POST only");
  if (!process.env.ANTHROPIC_API_KEY || !URL_ || !KEY) return no(503, "not_set_up");
  try {
    const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
    if (!token) return no(401, "Please sign in again.");
    const db = createClient(URL_, KEY, { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false, autoRefreshToken: false } });
    const { data: who, error: bad } = await db.auth.getUser(token);
    if (bad || !who?.user) return no(401, "Please sign in again.");
    const { data: jobs } = await db.from("members").select("role").eq("user_id", who.user.id).in("role", ["admin", "registrar", "teacher"]).limit(1);
    if (!jobs?.length) return no(403, "Your role doesn't allow that.");

    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
    const image = body.image;
    if (typeof image !== "string" || !image || image.length > MAX || !/^[A-Za-z0-9+/]+=*$/.test(image)) return no(400, "That picture could not be read. Take it again.");

    const answer = await new Anthropic({ timeout: 50_000, maxRetries: 0 }).beta.messages.create({
      model: MODEL,
      max_tokens: 16000,
      betas: BETAS,
      fallbacks: "default",
      output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
      messages: [{ role: "user", content: [{ type: "image", source: { type: "base64", media_type: "image/jpeg", data: image } }, { type: "text", text: PROMPT }] }],
    });
    if (answer.stop_reason !== "end_turn") return no(502, "The photo could not be read. Try a closer, brighter one.");
    const { names } = JSON.parse(answer.content.filter((b) => b.type === "text").map((b) => b.text).join(""));
    return res.status(200).json({ names: names.map((n) => String(n).trim().slice(0, 120)).filter(Boolean).slice(0, 300) });
  } catch (e) {
    console.error("names", e?.status || "", e?.message);
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) return no(503, "not_set_up");
    if (e instanceof Anthropic.RateLimitError) return no(429, "Too many photos right now. Try again in a minute.");
    return no(502, "The photo could not be read just now. Try again.");
  }
}
