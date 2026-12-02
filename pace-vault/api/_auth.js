// Shared by the api/ routes: who is calling, as a Supabase client that runs queries AS that user,
// so the database privacy rules apply to everything the server reads or writes for them.
import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;

export const supabaseConfigured = () => Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
export const fail = (status, message) => Object.assign(new Error(message), { status });

export async function signIn(req) {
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

export function readBody(req) {
  return typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
}
