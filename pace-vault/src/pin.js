// Team members sign in with their email and a 4-digit PIN.
// Supabase requires passwords of 6+ characters, so the PIN is wrapped in a fixed text before it is sent.
// This adds NO security: the real secret is only the 4 digits (10,000 possibilities). That trade-off was
// chosen knowingly for convenience. Email confirmation stays on, and Supabase rate-limits sign-in attempts.
export const PIN_PATTERN = /^\d{4}$/;
export const pinToPassword = (pin) => `pace-kreatyv-pin-${pin}`;
