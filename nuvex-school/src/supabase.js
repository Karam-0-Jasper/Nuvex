import { createClient } from "@supabase/supabase-js";
import { SUPABASE } from "./config.js";

export const configured = Boolean(SUPABASE.url && SUPABASE.key);
export const supabase = configured
  ? createClient(SUPABASE.url, SUPABASE.key, { auth: { persistSession: true, storageKey: "nuvex-school-auth" } })
  : null;
