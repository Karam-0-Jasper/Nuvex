# Pace Kreatyv (work app, code name Pace Vault)

**The Kreatyv Advantage.** Private work log, deadlines and file archive for **Pace Kreatyv**. Each team member reports what they did (photo shoot, video, edit, flyer, billboard, branding, social media) and attaches the files, at any size. Jac sees everyone's work. Everyone else sees only their own, unless Jac gives them review access.

## Newer features

- **Home screen:** the PACE KREATYV / The Kreatyv Advantage hero, your week in numbers, the studio assistant's note, deadlines, and the **team wall**. Jac (and anyone he gives review access) taps a person to open their page: projects in progress and everything they've submitted.
- **Deadlines:** "Still working on it" projects have a due date. A due date **more than 3 days away needs a written reason**, which Jac sees. The database enforces this too. **Mark as submitted** finishes a project; submitted work can't be reopened.
- **Studio assistant:** a short note on Home about what's due. Claude writes it when `ANTHROPIC_API_KEY` is set in Vercel; otherwise a plain rule-written note. It's asked once a day per phone, so the cost stays at cents.
- **Phone reminders:** "Turn on" on Home. Every morning at 08:00 (Monrovia), a Supabase job notifies people with work due tomorrow, due today or overdue, and sends Jac an overdue summary. Android works directly; iPhone needs "Add to Home Screen" first.
- **Themes:** Lights out (pure black) and Dim, switch in the top bar.
- **Sign-in with email + 4-digit PIN.** Chosen for convenience. A 4-digit PIN is weak (10,000 combinations); Supabase rate-limits sign-in attempts and email confirmation stays on, but there's no per-account lockout on the free plan.
- **Monthly report** (finished work only), with share, spreadsheet and print.
- **Contracts:** log each client deal (client, job, received date, due date, lead, price in USD or LRD) and move it through **Received → In progress → Delivered → Paid**. Record part-payments and see what's still owed. When reporting work, people pick the contract it's for, so each contract lists everything delivered for it.
  - **Finance access** (set per person in Team list; Jac always has it) is needed to add contracts, change stages and see prices or payments. Prices live in their own table that nobody else can read.
  - A member who **leads** a contract sees that contract (no prices) and can link their work to it.

## What's in phase 1

- **Report work:** type of work, title, client, date, notes, optional link, and any number of files.
- **Big files on weak data:** files go up in 8 MB chunks straight to Cloudflare R2. A dropped connection only retries that chunk. If the app is closed, picking the same file again continues from where it stopped. The screen stays awake while uploading.
- **Previews:** a small thumbnail is made on the phone, so nobody downloads a 2 GB video just to see what it is. Videos can be played (streamed) without downloading the whole file.
- **My work:** your own reports, newest first.
- **Team** (Jac, and anyone Jac gives access to): one week at a time. Who logged what, totals, and who hasn't logged anything yet.
- **Team list** (Jac only): add people by email (the roster is pre-filled, so you only type emails), remove people, give and remove review access.
- **Delete:** you can delete your own report for 24 hours after submitting (to fix mistakes). After that it's part of the record.

The privacy rules are enforced by the database itself (`supabase/schema.sql`), not just hidden in the app.

## Setup (one time, about 30 minutes)

### 1. Supabase (database + logins)
1. Create a new project at supabase.com (free plan is fine to start).
2. **SQL editor:** paste all of `supabase/schema.sql` and run it.
3. Still in the SQL editor, add Jac as the first boss (use his real email):
   ```sql
   insert into public.members (email, full_name, title, is_boss)
   values ('jac@example.com', 'Abubakar Jalloh (Jac)', 'CEO, Head of Every Department', true);
   ```
4. **Authentication → URL Configuration:** set Site URL to the app's address (e.g. `https://pace-vault.vercel.app`).
5. Leave **Confirm email ON.** Without it, anyone who knows a teammate's email could claim their account.
6. Copy **Project URL** and **anon public key** (Project Settings → API).

> Free Supabase projects pause after about a week with no activity. A team using it daily won't hit this.

### 2. Cloudflare R2 (file storage)
1. Cloudflare dashboard → R2 → create a bucket named `pace-vault` (needs a card on file; about $0.015 per GB per month, no download fees, first 10 GB free; check current prices on Cloudflare's R2 pricing page).
2. Bucket → Settings → **CORS policy**, paste (with your real app address):
   ```json
   [{ "AllowedOrigins": ["https://pace-vault.vercel.app"], "AllowedMethods": ["PUT", "GET"], "AllowedHeaders": ["*"], "MaxAgeSeconds": 3600 }]
   ```
3. R2 → **Manage API tokens** → create a token with *Object Read & Write* on this bucket only. Copy the Access Key ID, Secret Access Key and your Account ID.
4. Bucket → Settings → **Object lifecycle rules:** make sure there is a rule to abort incomplete multipart uploads after 7 days (cleans up abandoned uploads).

### 3. Vercel
New project from this repo, **Root Directory = `pace-vault`**. Environment variables (see `.env.example`):

| Name | Value |
|---|---|
| `VITE_SUPABASE_URL` | Supabase Project URL |
| `VITE_SUPABASE_ANON_KEY` | Supabase anon key |
| `R2_ACCOUNT_ID` | Cloudflare account ID |
| `R2_ACCESS_KEY_ID` | R2 token access key |
| `R2_SECRET_ACCESS_KEY` | R2 token secret (server only, never in code) |
| `R2_BUCKET` | `pace-vault` |
| `ANTHROPIC_API_KEY` | optional: lets Claude write the assistant note (server only) |

### 4. Add the team
Jac signs up with his email, confirms it, signs in, opens **Team list**, taps each name and types their email. Each person then opens the app, taps *First time? Create account*, and uses that exact email.

## Run locally
```
cd pace-vault && npm install && npm run dev
```
Put the two `VITE_` values in `pace-vault/.env`. The upload route (`api/files.js`) runs on Vercel. To test uploads locally use `vercel dev` with the R2 variables set.

## How it fits together
- `src/`: the React app. `uploader.js` is the resumable upload engine. `thumbs.js` makes previews.
- `api/files.js`: the only server code. It checks who you are with Supabase, then hands out 1-hour signed links for R2. The R2 secret never reaches the phone. File bytes go phone → R2 directly, never through Vercel.
- `supabase/schema.sql`: tables and privacy rules.

## Coming next
- **Phase 2:** contracts (received → in progress → delivered → paid), each linked to the work done for it. Money view for Khaos.
- **Phase 3:** WhatsApp history import and a weekly AI recap for Jac. For the import, export the group chat **"Without media"**: that's a small text file instead of 4.25 GB.
