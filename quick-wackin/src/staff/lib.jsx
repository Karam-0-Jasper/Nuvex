import { useCallback, useEffect, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import { DB, hasDb } from "../config.js";

export const db = hasDb ? createClient(DB.url, DB.key, { auth: { storageKey: "qw-staff" } }) : null;
export const ROLE = { owner: "Owner", manager: "Manager", kitchen: "Kitchen", rider: "Rider" };
export const PAID = { cash: "Cash", orange: "Orange Money", momo: "MTN MoMo", other: "Other" };
export const NEEDS_SIGNAL = "Could not reach the shop's system. Check the internet.";

const words = (e) => (/fetch|network|load failed/i.test(e.message) ? NEEDS_SIGNAL : e.message);
// Runs any Supabase call and gives back its data, or throws plain words.
export async function run(call) {
  const { data, error } = await call;
  if (error) throw new Error(words(error));
  return data;
}
// The staff edge function answers {error} in its body, which supabase-js hides behind a generic message.
export async function staffCall(body) {
  const { data, error } = await db.functions.invoke("staff", { body });
  if (error) throw new Error((await error.context?.json?.().catch(() => null))?.error || NEEDS_SIGNAL);
  return data;
}

// Loads something, keeps the last good copy if the signal drops, and can repeat every few seconds.
export function useLoad(load, deps = [], every = 0) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const again = useCallback(() => load().then((d) => { setData(d); setError(""); }, (e) => setError(e.message)), deps);
  useEffect(() => {
    let on = true;
    const go = () => load().then((d) => on && (setData(d), setError("")), (e) => on && setError(e.message));
    go();
    const t = every && setInterval(go, every);
    return () => { on = false; clearInterval(t); };
  }, deps);
  return { data, error, again };
}
// For buttons and forms: one at a time, and says what went wrong.
export function useDo(after) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const act = async (work) => {
    if (busy) return false;
    setBusy(true); setError("");
    try { await work(); await after?.(); return true; } catch (e) { setError(e.message); return false; } finally { setBusy(false); }
  };
  return { act, busy, error };
}
export const Err = ({ children }) => (children ? <p className="err" role="alert">{children}</p> : null);
export const Wait = ({ error }) => (error ? <Err>{error}</Err> : <p>One moment…</p>);
export const amount = (n) => Number(n).toLocaleString("en-US", { maximumFractionDigits: 2 });
