# Pace Vault

Private work log and file archive for **Pace Kreatyv**. Each team member reports what they did (photo shoot, video, edit, flyer, billboard, branding, social media) and attaches the files, at any size. Jac sees everyone's work. Everyone else sees only their own, unless Jac gives them review access.

## What's in phase 1

- **Report work:** type of work, title, client, date, notes, optional link, and any number of files.
- **Big files on weak data:** files go up in 8 MB chunks straight to Backblaze B2 storage. A dropped connection only retries that chunk. If the app is closed, picking the same file again continues from where it stopped. The screen stays awake while uploading.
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

### 2. Backblaze B2 (file storage)
Free for the first 10 GB with no card. Without a card, downloads are capped daily (about 1 GB a day at the time of writing; check Backblaze's pricing page). Add a card later to lift the caps; storage beyond 10 GB costs about $6 per TB per month.
1. backblaze.com → sign up for **B2 Cloud Storage**. Pick the **EU Central** region (closest to Liberia) if asked.
2. **Buckets → Create a Bucket.** Names are global across all Backblaze users, so use something like `pace-vault-pk`. Files in bucket: **Private**.
3. Note the bucket's **Endpoint** (like `s3.eu-central-003.backblazeb2.com`).
4. **Application Keys → Add a New Application Key:** access to this bucket only, type **Read and Write**. Copy the **keyID** and **applicationKey** (shown once).
5. Two bucket settings that the Backblaze website can't make, so they're set through Backblaze's API (Claude did this for the live app):
   - **CORS**, so phones can upload straight to the bucket:
     ```json
     [{ "corsRuleName": "pace-vault-app", "allowedOrigins": ["https://YOUR-APP.vercel.app"],
        "allowedOperations": ["s3_put", "s3_get", "s3_head"], "allowedHeaders": ["*"],
        "exposeHeaders": ["ETag"], "maxAgeSeconds": 3600 }]
     ```
   - **Lifecycle**: keep only the last version of each file (Backblaze otherwise keeps deleted files, and bills for them) and cancel unfinished uploads after 7 days:
     ```json
     [{ "fileNamePrefix": "", "daysFromHidingToDeleting": 1, "daysFromUploadingToHiding": null,
        "daysFromStartingToCancelingUnfinishedLargeFiles": 7 }]
     ```

### 3. Vercel
New project from this repo, **Root Directory = `pace-vault`**. Environment variables (see `.env.example`):

| Name | Value |
|---|---|
| `VITE_SUPABASE_URL` | Supabase Project URL |
| `VITE_SUPABASE_ANON_KEY` | Supabase anon key |
| `STORAGE_ENDPOINT` | `https://` + the bucket's Endpoint |
| `STORAGE_BUCKET` | the bucket name |
| `STORAGE_KEY_ID` | Backblaze keyID |
| `STORAGE_SECRET` | Backblaze applicationKey (server only, never in code) |

### 4. Add the team
Jac signs up with his email, confirms it, signs in, opens **Team list**, taps each name and types their email. Each person then opens the app, taps *First time? Create account*, and uses that exact email.

## Run locally
```
cd pace-vault && npm install && npm run dev
```
Put the two `VITE_` values in `pace-vault/.env`. The upload route (`api/files.js`) runs on Vercel. To test uploads locally use `vercel dev` with the STORAGE variables set.

## How it fits together
- `src/`: the React app. `uploader.js` is the resumable upload engine. `thumbs.js` makes previews.
- `api/files.js`: the only server code. It checks who you are with Supabase, then hands out 1-hour signed links for the storage. The storage secret never reaches the phone. File bytes go phone → Backblaze directly, never through Vercel.
- `supabase/schema.sql`: tables and privacy rules.

## Coming next
- **Phase 2:** contracts (received → in progress → delivered → paid), each linked to the work done for it. Money view for Khaos.
- **Phase 3:** WhatsApp history import and a weekly AI recap for Jac. For the import, export the group chat **"Without media"**: that's a small text file instead of 4.25 GB.
