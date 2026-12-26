// Signing in with the code the school gives, for staff without an email. Runs on Supabase, because making a login needs the
// secret key, which never leaves the server. It does its own checks, so it is deployed with verify_jwt off.
//   claim   first time: a join code + a password the person chooses → their login, already in the school
//   reset   the admin gives someone who signs in with a code a new password (shown once)
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
class Refuse extends Error {}
const BAD_CODE = "That code is not right, was already used, or has run out. If you used it before, sign in with it and your password.";

// Supabase logins need an email, so a code gets one that can never receive mail. Same rule in src/codes.js.
const emailFor = (code: string) => `${code.toLowerCase()}@code.nuvex-school.invalid`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return reply({ error: "Not allowed" }, 405);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  try {
    const body = await req.json().catch(() => ({}));

    if (body.action === "claim") {
      const code = String(body.code ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
      const password = typeof body.password === "string" ? body.password : "";
      if (!/^[A-Z0-9]{8}$/.test(code)) throw new Refuse("The code has 8 letters and numbers.");
      if (password.length < 8 || password.length > 72) throw new Refuse("Use a password of 8 to 72 characters.");
      const { data: row, error } = await db.from("join_codes").select("code").eq("code", code).is("used_by", null).gt("expires_at", new Date().toISOString()).maybeSingle();
      if (error) throw error;
      if (!row) throw new Refuse(BAD_CODE);
      const made = await db.auth.admin.createUser({ email: emailFor(code), password, email_confirm: true });
      if (made.error) throw /already|registered|exists/i.test(made.error.message) ? new Refuse(BAD_CODE) : made.error;
      const joined = await db.rpc("join_with_code", { p_code: code, p_user: made.data.user.id });
      if (joined.error) {
        await db.auth.admin.deleteUser(made.data.user.id); // the login just made here: without the school it is no use
        throw /bad_code/.test(joined.error.message) ? new Refuse(BAD_CODE) : joined.error;
      }
      return reply({ ok: true });
    }

    if (body.action === "reset") {
      const jwt = (req.headers.get("authorization") ?? "").replace(/^Bearer /i, "");
      const { data: who } = await db.auth.getUser(jwt);
      const school = String(body.school ?? ""), user = String(body.user ?? "");
      const role = async (u?: string) => u ? (await db.from("members").select("role").eq("school_id", school).eq("user_id", u).maybeSingle()).data?.role : null;
      if (await role(who?.user?.id) !== "admin") return reply({ error: "Only an administrator can do that." }, 403);
      // Only someone this school itself let in with a code, and who belongs to no other school: their login is this school's to look after.
      const { data: code } = await db.from("join_codes").select("code").eq("school_id", school).eq("used_by", user).eq("direct", true).limit(1).maybeSingle();
      const { count } = await db.from("members").select("*", { count: "exact", head: true }).eq("user_id", user);
      if (!code || !await role(user) || count !== 1) throw new Refuse("This person looks after their own password. They can use “Forgot your password?” when signing in.");
      const letters = "abcdefghjkmnpqrstuvwxyz23456789";
      const password = [...crypto.getRandomValues(new Uint8Array(40))].filter((b) => b < 248).slice(0, 10).map((b) => letters[b % 31]).join("");
      const done = await db.auth.admin.updateUserById(user, { password });
      if (done.error) throw done.error;
      return reply({ ok: true, password });
    }
    throw new Refuse("Unknown request.");
  } catch (e) {
    if (e instanceof Refuse) return reply({ error: e.message }, 400);
    console.error(e);
    return reply({ error: "Something went wrong. Try again." }, 500);
  }
});
