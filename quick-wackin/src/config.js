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
};

// Used only until the database answers (or when there isn't one). After that the owner's
// Settings page is in charge. CONFIRM: the flyer gives 8AM to 8PM for opening day only, and
// neither the menu nor the flyer mentions delivery, so it starts switched off.
export const SETTINGS = { opens: 8, closes: 20, closed_days: [], taking_orders: true, delivery_on: false, notice: "" };

export const DB = {
  url: import.meta.env.VITE_SUPABASE_URL || "",
  key: import.meta.env.VITE_SUPABASE_ANON_KEY || "",
};
export const hasDb = Boolean(DB.url && DB.key);
