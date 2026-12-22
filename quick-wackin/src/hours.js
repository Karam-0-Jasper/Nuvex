import { SHOP } from "./config.js";
// Monrovia keeps UTC all year, so UTC is the shop's clock even if the customer's phone is abroad.
export const shopDay = (d = new Date()) => d.getUTCDay();
export const isOpen = (d = new Date()) => d.getUTCHours() >= SHOP.opens && d.getUTCHours() < SHOP.closes;
export const cookedOn = (item, day) => !item.days || item.days.includes(day);
export const isOpeningDay = (d = new Date()) => d.toISOString().startsWith("2026-12-21");
const h12 = (h) => `${h % 12 || 12}${h < 12 ? "AM" : "PM"}`;
export const HOURS = `${h12(SHOP.opens)} to ${h12(SHOP.closes)}`;
export const OPENS = h12(SHOP.opens);
