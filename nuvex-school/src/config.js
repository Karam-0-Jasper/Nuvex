// The Supabase URL and anon (publishable) key are public by design: the database's privacy rules protect the data.
// Set them as VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in Vercel or a local .env file.
// Never put the service_role key here.
export const SUPABASE = {
  url: import.meta.env.VITE_SUPABASE_URL || "",
  key: import.meta.env.VITE_SUPABASE_ANON_KEY || "",
};
export const APP_NAME = "Nuvex School";

export const ROLES = {
  admin: "Administrator",
  registrar: "Registrar",
  teacher: "Teacher",
  bursar: "Bursar",
  librarian: "Librarian",
  nurse: "Nurse",
};
export const ROLE_HELP = {
  admin: "Everything, including money, staff and settings.",
  registrar: "Students, classes, admissions, grades and official documents.",
  teacher: "Sees students. Enters grades for their own subjects and takes attendance.",
  bursar: "Fees, payments, receipts and payroll.",
  librarian: "Books and loans.",
  nurse: "Students' health records.",
};
