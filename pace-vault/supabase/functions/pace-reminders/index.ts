// Pace Kreatyv daily reminders. Runs once a day from pg_cron (see supabase/schema.sql).
// Sends phone notifications for projects due tomorrow, due today, or overdue,
// and gives the boss a short overdue summary.
// Auth: a shared secret kept in Supabase Vault (no JWT; the gateway check is off for this function).
import postgres from "npm:postgres@3.4.5";
import webpush from "npm:web-push@3.6.7";

const APP_URL = "https://pace-vault-delta.vercel.app";

function sameSecret(a: string, b: string) {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function memberMessage(title: string, daysLeft: number) {
  if (daysLeft === 1) return { title: "Due tomorrow", body: `\"${title}\" is due tomorrow. Upload it in Pace Kreatyv when it's ready.` };
  if (daysLeft === 0) return { title: "Due today", body: `\"${title}\" is due today.` };
  const n = -daysLeft;
  return { title: "Overdue", body: `\"${title}\" was due ${n} day${n > 1 ? "s" : ""} ago. Submit it or tell Jac what's holding it up.` };
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return new Response("POST only", { status: 405 });
  const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { prepare: false, max: 1 });
  try {
    const rows = await sql`select name, decrypted_secret from vault.decrypted_secrets
      where name in ('pace_cron_secret', 'pace_vapid_private', 'pace_vapid_public')`;
    const secret = Object.fromEntries(rows.map((r) => [r.name, r.decrypted_secret]));
    if (!sameSecret(req.headers.get("x-cron-secret") ?? "", secret.pace_cron_secret ?? "")) {
      return new Response("forbidden", { status: 403 });
    }
    webpush.setVapidDetails(APP_URL, secret.pace_vapid_public, secret.pace_vapid_private);

    const due = await sql`
      select s.title, s.owner_id, (s.due_date - current_date) as days_left, m.full_name
      from public.submissions s join public.members m on m.user_id = s.owner_id
      where s.status = 'in_progress' and m.active and s.due_date <= current_date + 1
      order by s.due_date`;
    const bosses = await sql`select user_id from public.members where is_boss and active and user_id is not null`;

    // one notification per person: their most urgent item, plus a count if there are more
    const perPerson = new Map<string, { title: string; body: string }>();
    const counts = new Map<string, number>();
    for (const d of due) {
      counts.set(d.owner_id, (counts.get(d.owner_id) ?? 0) + 1);
      if (!perPerson.has(d.owner_id)) perPerson.set(d.owner_id, memberMessage(d.title, Number(d.days_left)));
    }
    for (const [id, msg] of perPerson) {
      const extra = (counts.get(id) ?? 1) - 1;
      if (extra > 0) msg.body += ` (+${extra} more due soon)`;
    }
    const overdue = due.filter((d) => Number(d.days_left) < 0);
    const outbox: { userId: string; title: string; body: string }[] = [];
    for (const [userId, msg] of perPerson) outbox.push({ userId, ...msg });
    if (overdue.length) {
      const names = [...new Set(overdue.map((d) => d.full_name))].join(", ");
      const body = `${overdue.length} project${overdue.length > 1 ? "s" : ""} overdue: ${names}. Open Pace Kreatyv to see the reasons.`;
      for (const b of bosses) outbox.push({ userId: b.user_id, title: "Overdue work", body });
    }

    let sent = 0, removed = 0, failed = 0;
    for (const item of outbox) {
      const subs = await sql`select endpoint, p256dh, auth from public.push_subscriptions where user_id = ${item.userId}`;
      for (const s of subs) {
        try {
          await webpush.sendNotification(
            { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
            JSON.stringify({ title: item.title, body: item.body, url: "/" }),
            { TTL: 12 * 3600 },
          );
          sent++;
        } catch (e) {
          const code = (e as { statusCode?: number }).statusCode;
          if (code === 404 || code === 410) {
            await sql`delete from public.push_subscriptions where endpoint = ${s.endpoint}`;
            removed++;
          } else {
            failed++;
            console.error("push failed", code, (e as Error).message);
          }
        }
      }
    }
    return Response.json({ due: due.length, overdue: overdue.length, messages: outbox.length, sent, removed, failed });
  } catch (e) {
    console.error(e);
    return Response.json({ error: "reminder run failed" }, { status: 500 });
  } finally {
    await sql.end();
  }
});
