// Shop details. From the restaurant's own flyer and menu unless marked CONFIRM.
export const SHOP = {
  street: "9th Street, Sinkor, Monrovia",
  building: "Ground floor, DB Heights Building",
  phones: [
    { show: "0889 222 999", dial: "+231889222999" },
    { show: "0772 222 999", dial: "+231772222999" },
  ],
  // CONFIRM: the menu gives this as a phone number. Check it is on WhatsApp.
  whatsapp: "231889222999",
  facebook: "https://www.facebook.com/quickwackin",
  // The flyer gives 8AM to 8PM for opening day. CONFIRM: same hours every day, and Sunday
  // (the menu lists no Sunday special). If these change, change shop_open() in supabase/schema.sql too.
  opens: 8,
  closes: 20,
};

// CONFIRM: the menu says nothing about delivery, so it is off. Set true here AND in
// place_order() in supabase/schema.sql once they have a rider.
export const DELIVERY = false;

export const DB = {
  url: import.meta.env.VITE_SUPABASE_URL || "",
  key: import.meta.env.VITE_SUPABASE_ANON_KEY || "",
};
export const hasDb = Boolean(DB.url && DB.key);
