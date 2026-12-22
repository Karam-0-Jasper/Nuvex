# Quick Wackin

Website, online ordering and shop management for Quick Wackin, a Liberian restaurant on 9th Street, Sinkor, Monrovia.

- **Customers** see what is cooking today, search the menu, and order for pick up, eating there or delivery. They follow the order, cancel it before cooking starts, rate it, and order the same again. They pay the shop when they get the food.
- **Staff** open `/#staff` and sign in. What they see depends on their job:

| Page | Owner | Manager | Kitchen | Rider |
|---|---|---|---|---|
| Orders | all | all | all | own deliveries, and ready ones nobody took |
| Counter (walk-in and phone orders) | yes | yes | yes | |
| Food today (plates per pot, sold out, what a plate uses) | yes | yes | yes, not prices | |
| Stock | yes | yes | yes | |
| Numbers (what sells most, sales, deliveries, materials) and Customers | yes | yes | | |
| Settings (hours, delivery areas, promo codes, who changed what) | yes | yes | | |
| Team (staff logins) | yes | | | |

- **Without a database** the site still works: orders go to the shop as a WhatsApp message.

## Run it

```bash
npm install
npm run dev
npm run build
npm run seed   # after changing src/menu.js: rewrites supabase/seed.sql
```

## Turn on the database

1. Make a Supabase project. In SQL Editor run `supabase/schema.sql`, then `supabase/seed.sql`.
2. Deploy `supabase/functions/staff` as an edge function named `staff`, with "Verify JWT" off (it does its own check).
3. Make the one-time owner code, using your own words in place of these:
   `insert into public.setup_codes values (encode(sha256('MY-SECRET-CODE'), 'hex'));` Use capital letters.
4. In Vercel add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (see `.env.example`), then redeploy.
5. Open `/#staff`, tap "First time? Use the setup code", and make the owner's login. The code then stops working. Add everyone else on the Team page.

**Do step 4 on the live site only when the kitchen is ready to watch `/#staff`.** From then on orders go there, not to WhatsApp.

Supabase pauses free projects after a quiet spell. If it is paused, placing an order fails and customers are told to call.

## Confirm with the shop

| What | Where |
|---|---|
| 0889 222 999 is on WhatsApp | `src/config.js` |
| Hours every day, and Sunday | Settings page (and `SETTINGS` in `src/config.js`, the backup) |
| Delivery: do they, where, and the fee | Settings page. Off until switched on |
| The one-line dish descriptions | `src/about.js` |
| Their own photos | see below |

## Photos

`src/photos.js` lists each dish's picture and who took it. Most are free-licence pictures from Wikimedia Commons that show the kind of dish, not this shop's plate; the licences require the credits shown on the site. To use the shop's own photo, put `name.webp` (720×540) and `name-s.webp` (160×160) in `public/food/` and set that dish to `{ file: "name" }`.
A dish with no photo falls back to a drawing from `src/art.jsx`.

## Deploy

Import the repo in Vercel and set **Root Directory** to `quick-wackin`.
