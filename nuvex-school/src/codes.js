// Staff without an email sign in with the code their school gave them. Supabase logins need an email, so a code stands for
// one that can never receive mail. The same rule is in supabase/functions/staff-login.
import { supabase } from "./supabase.js";
import { groupCode } from "./util.js";

const END = "@code.nuvex-school.invalid";
export const cleanCode = (t) => t.toUpperCase().replace(/[^A-Z0-9]/g, "");
/** What was typed in the sign-in box (an email, or a code with or without its dash) → the login's email. */
export const loginEmail = (t) => (t.includes("@") ? t.trim() : cleanCode(t).toLowerCase() + END);
export const isCodeLogin = (email = "") => email.endsWith(END);
/** How a login is shown to its owner: their email, or their code. */
export const loginName = (email = "") => (isCodeLogin(email) ? "code " + groupCode(email.slice(0, -END.length).toUpperCase()) : email);

/** Ask the staff-login function to do something. Throws its plain message when it says no. */
export async function staffLogin(body) {
  const { data, error } = await supabase.functions.invoke("staff-login", { body });
  if (!error) return data;
  const said = await error.context?.json?.().catch(() => null);
  throw new Error(said?.error || "That did not go through. Check your signal and try again.");
}
