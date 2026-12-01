// App settings. The Supabase URL and anon key are public by design (the database privacy rules protect the data).
// Set them as VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in Vercel or a local .env file.
export const SUPABASE = {
  url: import.meta.env.VITE_SUPABASE_URL || "",
  key: import.meta.env.VITE_SUPABASE_ANON_KEY || "",
};

export const COMPANY = "Pace Kreatyv";
export const APP_NAME = "Pace Vault";

export const WORK_TYPES = [
  { id: "photo", label: "Photo shoot", icon: "📷" },
  { id: "video", label: "Video shoot", icon: "🎥" },
  { id: "edit", label: "Video edit", icon: "🎞️" },
  { id: "design", label: "Flyer / graphic", icon: "🖼️" },
  { id: "billboard", label: "Billboard", icon: "🪧" },
  { id: "branding", label: "Branding", icon: "✦" },
  { id: "social", label: "Social media", icon: "📱" },
  { id: "other", label: "Other", icon: "•" },
];
export const typeOf = (id) => WORK_TYPES.find((t) => t.id === id) || WORK_TYPES.at(-1);

// The team, so the boss only has to type each person's email on the Team list screen.
export const ROSTER = [
  { full_name: "Abubakar Jalloh (Jac)", title: "CEO, Head of Every Department", is_boss: true },
  { full_name: "Khaos", title: "Financial Head" },
  { full_name: "Rohi Nelson", title: "Assistant Head of Operations" },
  { full_name: "Perter C Turay", title: "Photographer / Videographer (Editor)" },
  { full_name: "Tayo Davies", title: "Photographer / Videographer (Editor)" },
  { full_name: "Ernest Flomo", title: "Videographer (Editor)" },
  { full_name: "Karamba Zelany", title: "Photographer / Videographer (Editor)" },
  { full_name: "Matthew Jalloh", title: "Photographer / Videographer (Editor)" },
  { full_name: "Mustapha Bah", title: "Graphic Designer" },
  { full_name: "Areece Augustus", title: "Graphic Designer" },
  { full_name: "Shonell Tokpah", title: "Social Media Manager" },
];
