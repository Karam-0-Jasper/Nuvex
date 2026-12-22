import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// WhatsApp and Facebook only show a link picture when its address is complete,
// so the live address Vercel gives us at build time is written into index.html.
const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
const site = host ? `https://${host}` : "";

export default defineConfig({
  plugins: [react(), { name: "site-url", transformIndexHtml: (html) => html.replaceAll("__SITE__", site) }],
});
