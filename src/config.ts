/**
 * Public build settings. The deployed build does not read .env files, so the public
 * Supabase values live here. Both are safe in frontend code: the anon key is public
 * and the data is protected by row level security. Never put a secret key here.
 * A VITE_ env var, when set, still wins (local dev, Vercel).
 */
export const SUPABASE_URL = 'https://pofmyqosrqdpnphbeqju.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_Xkz1J5e8YkKck7T42yxzqA_VPSFtLK2';

/** Web push: the public half of the app's push key (the private half is a Supabase secret). */
export const VAPID_PUBLIC_KEY = 'BDV-IVHcvcjQT1U-gV7aQjy0qst-Zlf4xXVtJHi4A2tbjJlmPd3OHBpX_8UXRcCie5A7MpC6eSDz--rDqDTe6GQ';
