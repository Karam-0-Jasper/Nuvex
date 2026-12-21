// Writes supabase/seed.sql from src/menu.js, so the menu is typed in one place only.
import { writeFileSync } from "node:fs";
import { MENU } from "../src/menu.js";
const q = (s) => `'${s.replaceAll("'", "''")}'`;
const rows = MENU.map((m) => `  (${q(m.id)}, ${q(m.section)}, ${q(m.name)}, ${m.price}, ${q(m.note)}, ${m.days ? `'{${m.days}}'` : "null"}, ${m.sort})`);
writeFileSync(new URL("../supabase/seed.sql", import.meta.url), `-- Made by \`npm run seed\` from src/menu.js. Do not edit by hand.
-- Safe to run again: dishes already in the database keep the price the kitchen set.
insert into public.menu_items (id, section, name, price, note, days, sort) values
${rows.join(",\n")}
on conflict (id) do nothing;
`);
console.log(`${rows.length} dishes written`);
