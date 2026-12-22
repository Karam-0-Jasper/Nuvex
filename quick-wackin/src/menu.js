// The printed menu. Prices in US dollars.
// This list is what shows before the database answers (or when there isn't one).
// After changing it, run `npm run seed` so supabase/seed.sql matches.
export const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-");
const list = (section, rows) => rows.map(([name, price, note = ""]) => ({ id: slug(name), section, name, price, note, days: null }));
const special = (name, days, price = 9) => ({ id: slug(name), section: "specials", name, price, note: "", days });

export const MENU = [
  special("Torborgee", [1, 3]),
  special("Palm Butter", [3]),
  special("Kidney Beans", [2]),
  special("Okra", [4]),
  special("Check Rice and Gravy", [5]),
  special("Goat Soup", [6], 10),
  special("Dry Rice", [6]),
  special("Bitter Leaf", [6], 10),
  special("Potato Greens", [1, 2, 3, 4, 5]),
  special("Palava Sauce", [1]),
  special("Cassava Leaf", [1, 2, 3, 4, 5]),
  ...list("breakfast", [["Gravy", 9.5, "Eddoes, cassava, plantain"]]),
  ...list("combo", [["Fried Rice Combo", 7, "Chicken, plantain, water"]]),
  ...list("everyday", [["Grilled Chicken", 7], ["Grilled Fish", 10], ["Roasted Meat", 10], ["Fried Rice", 4], ["Attieke", 4]]),
  ...list("burgers", [["Wackin Burger", 8], ["Wackin Bacon Burger", 9], ["Crispy Chicken Burger", 6.8], ["Spicy Chicken Burger", 7], ["Big Wackin Burger", 11.5]]),
  ...list("wings", [["Chicken Wings 6 pcs", 6], ["Chicken Wings 10 pcs", 9], ["Chicken Wings 20 pcs", 15]]),
  ...list("pastries", [["Sausage Rolls", 2], ["Meat Pie", 2.5], ["Chicken Pie", 2.5], ["Doughnut", 2.5], ["Cornbread", 2.5], ["Banana Bread", 2.5], ["Shortbread", 2.5]]),
  ...list("addons", [["Wackin Fries", 3], ["Extra Cheese", 1], ["Extra Bacon", 2], ["Extra Beef Patty", 2.5], ["Eggs", 1], ["Plantain", 4]]),
  ...list("drinks", [["Bottled Water", 1], ["Coke", 2.5], ["Fanta", 2.5], ["Sprite", 2.5], ["Tonic", 2.5], ["Beer", 3], ["Heineken", 3.5], ["Tsingtao", 4], ["Savanna Dry", 4], ["Stout", 3.5], ["Breezer", 3.5]]),
].map((item, sort) => ({ ...item, sort, available: true }));

export const money = (n) => `$${Number(n).toFixed(2)}`;
