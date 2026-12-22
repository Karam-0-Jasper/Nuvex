// Writes supabase/seed.sql from src/menu.js, so the menu is typed in one place only.
import { writeFileSync } from "node:fs";
import { MENU } from "../src/menu.js";
const q = (s) => `'${s.replaceAll("'", "''")}'`;
const rows = MENU.map((m) => `  (${q(m.id)}, ${q(m.section)}, ${q(m.name)}, ${m.price}, ${q(m.note)}, ${m.days ? `'{${m.days}}'` : "null"}, ${m.sort})`);

// A starting list for the stock room. No amounts: the shop counts its own shelves.
const STOCK = {
  bag: ["Rice", "Attieke", "Flour", "Sugar", "Charcoal"],
  gallon: ["Palm oil", "Vegetable oil"],
  bundle: ["Potato greens", "Cassava leaf", "Bitter leaf", "Palava leaf"],
  kg: ["Okra", "Palm nuts", "Kidney beans", "Bitterballs", "Onions", "Pepper", "Tomatoes", "Eddoes", "Cassava", "Potatoes", "Chicken", "Chicken wings", "Beef", "Beef patties", "Goat meat", "Fish", "Dry fish", "Bacon", "Sausage meat"],
  piece: ["Plantain", "Burger buns", "Eggs", "Cheese slices", "Takeaway plates"],
  pack: ["Seasoning cubes", "Salt", "Butter"],
  bottle: ["Bottled water", "Coke", "Fanta", "Sprite", "Tonic", "Beer", "Heineken", "Tsingtao", "Savanna Dry", "Stout", "Breezer"],
};
const stock = Object.entries(STOCK).flatMap(([unit, names]) => names.map((n) => `  (${q(n)}, ${q(unit)})`));
writeFileSync(new URL("../supabase/seed.sql", import.meta.url), `-- Made by \`npm run seed\`. Do not edit by hand.
-- Safe to run again: anything already in the database keeps the price and count the shop set.
insert into public.menu_items (id, section, name, price, note, days, sort) values
${rows.join(",\n")}
on conflict (id) do nothing;

insert into public.ingredients (name, unit) values
${stock.join(",\n")}
on conflict (name) do nothing;
`);
console.log(`${rows.length} dishes, ${stock.length} stock lines written`);
