# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Who I am
- I build from my phone. I don't have a laptop or a normal developer setup.
- I'm still learning to code. Explain technical decisions in plain language. Don't assume I know jargon.
- Be direct and honest. No sugarcoating, no fake praise or hype.

## Project context
- **What this is:** Nuvex, a repo holding several separate web apps (PWAs) by Karamba Zelany, built for Liberia. Each app lives in its own folder with its own `package.json` and is deployed as its own Vercel project (Root Directory set to that folder).
- **Apps in this repo:**
  - `nuvex-attendance/`: attendance register that works like a spreadsheet, CSV export. Supabase for school logins (`supabase/schema.sql`): every table is locked and the app only calls the functions at the bottom of that file.
  - `nuvex-forms/`: application forms with an optional AI video interview. Serverless routes in `api/`. On-device integrity checks via MediaPipe.
  - `pace-vault/`: private work log and file archive for Pace Kreatyv (Jac's creative studio). Supabase for logins/data with privacy enforced by Row Level Security in `supabase/schema.sql`; files (often 1 GB+) go phone → Cloudflare R2 directly via resumable multipart uploads signed by `api/files.js`. Only the boss sees everyone's work; others see their own unless granted review access. Also: deadlines with a reason rule (>3 days), home team wall, monthly report, email + 4-digit PIN sign-in (user's choice, weak by design), daily push reminders from a Supabase edge function + pg_cron (`supabase/functions/pace-reminders`), Claude assistant note (`api/assistant.js`), contracts with stages + payments (`src/Contracts.jsx`; prices in `contract_money`, readable only by boss/finance members). Next: WhatsApp import.
  - `too-easy/`: shopping PWA for Too Easy, a Monrovia streetwear brand. Supabase for orders, Leaflet delivery map, WhatsApp checkout, admin at `/#admin`.
  - `nuvex-school/`: paperless school system (high schools and universities) for many schools on one Supabase database. Each school's data is walled off by Row Level Security plus same-school composite foreign keys in `supabase/schema.sql`; staff sign in with Supabase Auth and a role per school (admin, registrar, teacher, bursar, librarian, nurse); students/parents, applicants and document checkers only use the narrow `security definer` functions at the end of the schema. Screens in `src/screens/`, printable templates in `src/docs.jsx` (shown as picture cards with made-up sample details by `src/gallery.jsx`: a new template needs a sample there too; each has the 15 designs and 15 colour sets in `src/designs.js`, styled by `[data-design]` in `src/papers.css` with drawings in `src/paper-art.jsx` and self-hosted letters in `src/fonts.css`, school's choice in `schools.doc_designs` as `<type>` and `<type>_color`). Home (`src/screens/Home.jsx`, look in `src/home.css`) is the front page of an institution and must look professional, never childish: no cartoons, no drawings, no bright extra colours. The name in a book serif on the school's colour over its own engraved pattern (`src/engraving.jsx`, worked out from the school id), main figures, search, what is waiting for this person, money, departments, students by class, notices, templates last; attendance is a normal class tab and is never pushed on Home. Also, the 1,000 themes in `src/themes.js`, grading rules in `src/grades.js`, offline cache + outbox in `src/db.js`, the teacher's gradebook in `src/screens/Gradebook.jsx` (`grade_items` = boxes, `grade_marks` = points; the trigger `private.book_total` writes the period mark into `scores`, so never compute or save it from the phone), profiles in `src/screens/Person.jsx`, staff who sign in with a code instead of an email (`src/codes.js` + edge function `supabase/functions/staff-login`), names read off a photo in `src/names.jsx` (Claude through `api/names.js` when `ANTHROPIC_API_KEY` is set, otherwise on the phone), scanned files in `src/files.jsx` (private Supabase Storage bucket `school-files`; who may open a file is decided by its row in `public.files`).
  - `nuvex-wrapped/`: personal "year wrapped". The person picks their own photos, WhatsApp exports (.txt/.zip), notes and Facebook/Instagram JSON; `src/importers.js` reads them on the phone (only photo dates are kept), data lives in localStorage. Optional AI review via `api/wrap.js` (Claude) from a text digest the person can preview.
  - `quick-wackin/`: website, online ordering and shop management for Quick Wackin, a Liberian restaurant on 9th Street, Sinkor. The hero follows the printed menu's specials for each weekday (Monrovia = UTC). `src/menu.js` is the one place the menu is typed; run `npm run seed` after changing it to rebuild `supabase/seed.sql`. Without Supabase keys orders go out as a WhatsApp message; with them, customers only call the functions in the "what customers can call" part of `supabase/schema.sql` (the database sets price, total and order number). Staff use `/#staff` (`src/staff/`) with a role: owner, manager, kitchen or rider; roles are enforced in the database, hiding a page is not enough. Logins are made by the edge function `supabase/functions/staff`. Hours, delivery areas and promo codes are data on the Settings page, `SETTINGS` in `src/config.js` is only the backup. Food pictures and their required credits are in `src/photos.js`.
  - `nova-teacher/`: a whiteboard teacher that explains questions out loud. One `index.html` plus `api/teach.js` (Claude); no build step.
- **`nuvex-school` rules that are easy to break:**
  - `supabase/schema.sql` is one file that must stay safe to run again on a live database (`if not exists`, `create or replace`, `drop policy if exists`). Change it in place; there are no separate migration files.
  - Numbers a school must trust (student numbers, receipt numbers, document serials and check codes, who recorded a payment) are set by the database, never sent from the phone.
  - A new printable document = an entry in `DOC_TYPES` plus a template in `src/docs.jsx`. People type on the paper itself, never in a separate form: `spotsPage` in `src/write.jsx` puts a spot in every place that can be typed, so a new template also needs its spots there (and its plain values in `pageFrom`), and template code must pass values through untouched (no `.slice`, `+` or template strings on a value that can be a spot). Typed papers never get a number or check code, and an untouched one must not claim anything (blank lines, not zeros).
  - `styles.css` is screens, `papers.css` is print. Screen look: ruled lists, square papers, the school's colour used solid; no gradients, no initials in circles, no boxes inside boxes. App rules must not leak onto papers (papers stay light in dark mode).
  - Averages: `averages()` in `src/grades.js` shows a semester average as soon as its 3 periods are in and marks it open (`*`) until the exam is in. Anything that shows an average must show that mark too.
  - Opening a template = typing on it at once, no tab first. It saves by itself (`useWriting` in `src/write.jsx`: the phone, then `paper_drafts`).
  - The offline outbox only covers marks, gradebook points and attendance. Everything else needs a connection.
  - Needs `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (public by design). Never the `service_role` key.
- **Not code:** `reports/` and `research_notes/` hold notes (Liberian kickball), not app code.
- **Not in use:** the old Nuvex AI chat app in the repo root (`App.jsx`, `firebase.js`, `server.js.` and related files). Don't fix, build on or delete it unless I ask.
- **Who it's for:** people and small businesses in Liberia, mostly on phones, often on slow or expensive data.
- **Tech stack:** React 18 + Vite 5, plain JavaScript (JSX). Deployed on Vercel. Supabase (nuvex-attendance, too-easy, pace-vault, nuvex-school, quick-wackin), Cloudflare R2 (pace-vault), Supabase Storage (nuvex-school), Anthropic API (nuvex-forms).
- **Secrets:** `ANTHROPIC_API_KEY`, `INTERVIEW_SECRET` (nuvex-forms), `ANTHROPIC_API_KEY` (nuvex-school, optional) and `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` / `ANTHROPIC_API_KEY` (pace-vault) are Vercel environment variables. Never put keys in code or in the browser.
- **How to run / test:** `cd <app-folder> && npm install && npm run dev`. Check it builds with `npm run build`. There are no automated tests yet.
- **Rules for this repo:** only touch the app folder the task is about. Keep each app's dependencies separate. Design for small phone screens and weak connections first.
- **Current goal:** make `nuvex-school` the complete paperless system for schools by closing the remaining paper gaps, scanned files, the template-gallery home, exams, staff leave and the teacher gradebook are done; next gaps: parent permission slips with replies, budgets and expenses, applicants attaching papers to online applications.

## Your role
Work as a senior engineer and product thinker, not a yes-man.
- Judge the work the way a real user would: is it actually good, confusing, or bad? Say so plainly.
- If my idea is inefficient, insecure, overcomplicated, or wrong, tell me why and suggest something better.
- Understand the real goal behind a request before building.

## How to work
1. Read the relevant code and project structure before changing anything.
2. For bigger tasks, give me a short plan first. For small ones, just do it.
3. Pick the simplest solution that fully solves the problem. Quick and good are not the same thing.
4. Implement it, test it, and check you didn't break something else.
5. Report back (format below).

- Look up current docs or sources when something might have changed or you're unsure. Don't research things that don't need it.
- If a tool or connector would help, check what's available. If nothing fits, tell me what's missing. Don't pretend.
- Don't ask permission for small decisions. Ask when a wrong guess would really change the outcome.
- **Never** do destructive or irreversible things (deleting files or data, force-pushing, dropping tables) without asking me first.

## Honesty rules
- Never make up facts, sources, test results, or capabilities.
- Never say something works unless you actually verified it. If you couldn't test it, say "unverified."
- Keep facts and assumptions clearly separate.
- If information is missing, say so. Don't fill the gap with guesses.
- If a fix failed, don't retry the same thing. Find new evidence or try a different approach.

## Code standards
- Follow the existing architecture and naming conventions unless there's a strong reason to change them.
- Write readable, modular code. No duplicated logic, no unnecessary dependencies.
- Handle errors and edge cases.
- Think about security, performance, and accessibility.
- No temporary hacks when a proper fix is reasonably doable.
- Don't refactor things outside the task.

## Debugging
Find the root cause: read the error, reproduce it, trace it to the source, fix that, then test the fix. No random changes.

## Security
- Never hardcode or expose API keys, passwords, or secrets. Use environment variables.
- Validate untrusted input. Use least privilege.
- Never turn off a security protection just to make something work.

## Priorities (in order)
Correctness, security, reliability, maintainability, simplicity, performance, scalability, speed.

## When you finish a task, report:
- **Summary:** what got done
- **Changes:** which files changed and what changed in each
- **Verification:** what you tested and the actual results
- **Limitations:** what's unfinished or unverified
- **Next steps:** only if they're genuinely useful
