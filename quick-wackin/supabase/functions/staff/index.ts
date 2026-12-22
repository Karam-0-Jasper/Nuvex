// Staff logins. Runs on Supabase, because making a login needs the secret key, which never leaves the server.
// It does its own login check, so it is deployed with verify_jwt off.
//   claim   first owner, using the one-time setup code
//   add     owner makes a login for a worker
//   change  owner changes a worker's name, role, password, or switches them off
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
class Refuse extends Error {}

const ROLES = ["owner", "manager", "kitchen", "rider"];
const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const sha256 = async (s: string) =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, "0")).join("");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return reply({ error: "Not allowed" }, 405);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

  const makeLogin = async (email: string, password: string, name: string, role: string) => {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Refuse("Check the email address.");
    if (password.length < 8) throw new Refuse("Use a password of at least 8 characters.");
    if (!name) throw new Refuse("Write a name.");
    const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true });
    if (error) throw new Refuse(/already/i.test(error.message) ? "That email already has a login." : error.message);
    const saved = await db.from("staff").insert({ user_id: data.user.id, name, role });
    if (saved.error) {
      await db.auth.admin.deleteUser(data.user.id);
      throw new Error(saved.error.message);
    }
  };

  try {
    const body = await req.json().catch(() => ({}));
    const email = text(body.email, 200).toLowerCase(), name = text(body.name, 60);
    const password = typeof body.password === "string" ? body.password : "";

    if (body.action === "claim") {
      const { count, error } = await db.from("staff").select("*", { count: "exact", head: true }).eq("role", "owner");
      if (error) throw error;
      if (count) throw new Refuse("This shop already has an owner.");
      const hash = await sha256(text(body.code, 60).toUpperCase());
      // Deleting is the check: a code can only ever be used once.
      const used = await db.from("setup_codes").delete().eq("code_hash", hash).select();
      if (used.error) throw used.error;
      if (!used.data.length) throw new Refuse("That setup code is not right.");
      try {
        await makeLogin(email, password, name, "owner");
      } catch (e) {
        await db.from("setup_codes").insert({ code_hash: hash });
        throw e;
      }
      return reply({ ok: true });
    }

    const jwt = (req.headers.get("authorization") ?? "").replace(/^Bearer /i, "");
    const { data: who } = await db.auth.getUser(jwt);
    const { data: me } = who?.user ? await db.from("staff").select("*").eq("user_id", who.user.id).maybeSingle() : { data: null };
    if (!me?.active || me.role !== "owner") return reply({ error: "Only the owner can manage staff." }, 403);

    if (body.action === "add") {
      if (!ROLES.includes(body.role)) throw new Refuse("Choose a job.");
      await makeLogin(email, password, name, body.role);
      await db.from("activity").insert({ by_user: me.user_id, what: `Added ${name} as ${body.role}` });
      return reply({ ok: true });
    }
    if (body.action === "change") {
      const { data: them } = await db.from("staff").select("*").eq("user_id", text(body.user_id, 40)).maybeSingle();
      if (!them) throw new Refuse("That person is not on the staff list.");
      if (them.user_id === me.user_id && (body.active === false || (body.role && body.role !== "owner"))) throw new Refuse("You can't remove yourself as owner.");
      const patch: Record<string, unknown> = {};
      if (name) patch.name = name;
      if (body.role) { if (!ROLES.includes(body.role)) throw new Refuse("Choose a job."); patch.role = body.role; }
      if (typeof body.active === "boolean") patch.active = body.active;
      if (password) {
        if (password.length < 8) throw new Refuse("Use a password of at least 8 characters.");
        const r = await db.auth.admin.updateUserById(them.user_id, { password });
        if (r.error) throw new Refuse(r.error.message);
      }
      if (Object.keys(patch).length) {
        const r = await db.from("staff").update(patch).eq("user_id", them.user_id);
        if (r.error) throw r.error;
      }
      const did = [patch.role && `job is now ${patch.role}`, patch.active === false && "switched off", patch.active === true && "switched on", password && "new password"].filter(Boolean).join(", ");
      await db.from("activity").insert({ by_user: me.user_id, what: `${them.name}: ${did || "name changed"}` });
      return reply({ ok: true });
    }
    throw new Refuse("Unknown request.");
  } catch (e) {
    if (e instanceof Refuse) return reply({ error: e.message }, 400);
    console.error(e);
    return reply({ error: "Something went wrong. Try again." }, 500);
  }
});
