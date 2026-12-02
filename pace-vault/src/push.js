// Phone reminders (web push). The daily job in Supabase sends them; this file only signs a phone up.
import { supabase } from "./supabase.js";
import { VAPID_PUBLIC_KEY } from "./config.js";

const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
const isInstalled = () => window.matchMedia?.("(display-mode: standalone)").matches || navigator.standalone === true;

function keyBytes(base64url) {
  const b64 = (base64url + "=".repeat((4 - (base64url.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}

/** "on" | "off" | "denied" | "install-first" (iPhone needs Add to Home Screen) | "unsupported" */
export async function reminderStatus() {
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    return isIOS() && !isInstalled() ? "install-first" : "unsupported";
  }
  if (Notification.permission === "denied") return "denied";
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  return sub ? "on" : "off";
}

export async function turnOnReminders() {
  const reg = await navigator.serviceWorker.register("/sw.js");
  await navigator.serviceWorker.ready;
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error("Notifications are blocked. Allow them for this app in your phone settings.");
  const sub = (await reg.pushManager.getSubscription())
    || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID_PUBLIC_KEY) }));
  const { endpoint, keys } = sub.toJSON();
  const { error } = await supabase.from("push_subscriptions").insert({ endpoint, p256dh: keys.p256dh, auth: keys.auth });
  // 23505 = this phone is already registered (fine)
  if (error && error.code !== "23505") throw new Error(error.message);
}

export async function turnOffReminders() {
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  await supabase.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
  await sub.unsubscribe();
}
