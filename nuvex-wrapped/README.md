# Nuvex Wrapped

A private "year wrapped" for your own life. Add your photos, WhatsApp chats, notes and Facebook/Instagram data,
write a line about your days, and get a review of your year: the days that stood out, what went well, what went
wrong, and what to keep, stop and start next year.

## How it gets your data (and why it works this way)
Phones don't let any app read WhatsApp, Facebook, the gallery or other apps' notes by itself. So the person hands
the app their own files:

| Source | How | What's kept |
|---|---|---|
| Photos & videos | Pick them from the gallery | Only the date each was taken (from inside the photo, else the file name, else the file date) |
| WhatsApp | Chat → Export chat → Without media → pick the `.txt` (Android) or `.zip` (iPhone) | Messages per day, per chat, after-midnight counts, a few short excerpts |
| Notes / diary | `.txt` / `.md` files, or paste text | The text, split into days by date headings |
| Facebook / Instagram | "Download your information" in **JSON** → pick the zip | Posts and comments per day, with their text |
| Diary in the app | Type it on the Wrap or Days tab | Your words |

Everything is read and saved on the phone (browser storage). Nothing is uploaded except when the person taps
**Make my wrap**: then a text summary (counts per day, notes, diary, and message excerpts only if they turn that on)
goes to Claude through `api/wrap.js`. They can read the exact text before sending. The server doesn't store it.

## Turning the AI on
In the Vercel project for `nuvex-wrapped` (Root Directory `nuvex-wrapped`), add **Settings → Environment Variables**:

| Name | Value |
|---|---|
| `ANTHROPIC_API_KEY` | Your key from console.anthropic.com |

Without it, everything works except the AI review (people still get the numbers, the calendar and their diary).
Model: Claude Opus 5.5. A very full year sends up to about 70k tokens, so expect roughly $0.05–0.50 per wrap (estimate, not measured).
**Set a spending limit in the Anthropic Console: the API route is public.**

## Run it
```bash
cd nuvex-wrapped
npm install
npm run dev
```
