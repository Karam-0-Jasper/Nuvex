# Quick Wackin

Website and online ordering for Quick Wackin, a Liberian restaurant on 9th Street, Sinkor, Monrovia.

- **Customers** see what is cooking today (it follows the printed menu's day-by-day specials), fill a bag and order for pick up or to eat there. They pay the shop.
- **The kitchen** opens `/#kitchen`, signs in, and sees orders arrive. They move each one from new to cooking to ready, mark dishes sold out and change prices.
- **Without a database** the site still works: orders go to the shop as a WhatsApp message.

## Run it

```bash
npm install
npm run dev
npm run build
npm run seed   # after changing src/menu.js: rewrites supabase/seed.sql
```

## Confirm with the shop

| What | Where |
|---|---|
| 0889 222 999 is on WhatsApp | `src/config.js` |
| 8AM to 8PM is every day, and whether they open Sunday | `src/config.js` and `shop_open()` in `supabase/schema.sql` |
| Delivery (off: the menu doesn't mention it) | `DELIVERY` in `src/config.js` and `place_order()` in `supabase/schema.sql` |
| Real photos of the soups and burgers | put them in `public/food/`; soups go in `PHOTOS` in `src/art.jsx` |

## Turn on the order database

1. Make a Supabase project. In SQL Editor run `supabase/schema.sql`, then `supabase/seed.sql`.
2. Authentication > Users > Add user: make the kitchen's email and password.
3. In SQL Editor: `insert into public.staff select id from auth.users where email = 'kitchen@example.com';`
4. In Vercel add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (see `.env.example`), then redeploy.

Supabase pauses free projects after a quiet spell. If it is paused, placing an order fails and customers are told to call.

## Deploy

Import the repo in Vercel and set **Root Directory** to `quick-wackin`.
