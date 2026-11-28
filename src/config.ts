/**
 * Public build settings. Hosts like Embarko do not read .env files, so the public
 * Supabase values live here. Both are safe in frontend code: the anon key is public
 * and the data is protected by row level security. Never put a secret key here.
 * A VITE_ env var, when set, still wins (local dev, Vercel).
 */
export const SUPABASE_URL = 'https://pofmyqosrqdpnphbeqju.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_Xkz1J5e8YkKck7T42yxzqA_VPSFtLK2';
