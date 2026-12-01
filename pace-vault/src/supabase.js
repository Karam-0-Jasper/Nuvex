import { createClient } from "@supabase/supabase-js";
import { SUPABASE } from "./config.js";

export const configured = Boolean(SUPABASE.url && SUPABASE.key);
export const supabase = configured
  ? createClient(SUPABASE.url, SUPABASE.key, { auth: { persistSession: true, storageKey: "pace-vault-auth" } })
  : null;

/** Call the server's file route as the signed-in user. */
export async function filesApi(action, body = {}) {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("Please sign in again.");
  const res = await fetch("/api/files", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ action, ...body }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(json.error || `Server error ${res.status}`), { status: res.status });
  return json;
}
