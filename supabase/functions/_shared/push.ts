// Sending web push notifications. Keys come from Supabase secrets:
// VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (a URL or mailto: of the app).
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

export interface PushRow {
  endpoint: string;
  player_id: string;
  p256dh: string;
  auth: string;
  timezone: string;
  prefs: Record<string, boolean>;
  sent: Record<string, string>;
}

export interface Note {
  title: string;
  body: string;
  /** where a tap opens the app, e.g. "/?tab=guild" */
  url?: string;
  /** same tag replaces an older notification instead of stacking */
  tag?: string;
}

let ready = false;
function setup() {
  if (ready) return;
  webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT') ?? 'https://arise-rust.vercel.app', Deno.env.get('VAPID_PUBLIC_KEY')!, Deno.env.get('VAPID_PRIVATE_KEY')!);
  ready = true;
}

/** Send one notification to one device. Removes the device if it no longer exists. Returns true if sent. */
export async function sendPush(admin: SupabaseClient, row: PushRow, note: Note): Promise<boolean> {
  setup();
  try {
    await webpush.sendNotification({ endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } }, JSON.stringify(note), { TTL: 3 * 3600 });
    return true;
  } catch (e) {
    const code = (e as { statusCode?: number }).statusCode;
    if (code === 404 || code === 410) await admin.from('push_subscriptions').delete().eq('endpoint', row.endpoint);
    else console.error('push failed', code, (e as Error).message);
    return false;
  }
}

/** Send to every device of these players that wants this kind of reminder. */
export async function pushToPlayers(admin: SupabaseClient, playerIds: string[], kind: string, note: Note) {
  if (!playerIds.length) return 0;
  const { data } = await admin.from('push_subscriptions').select('*').in('player_id', playerIds);
  let n = 0;
  for (const row of (data ?? []) as PushRow[]) if (row.prefs?.[kind] !== false && (await sendPush(admin, row, note))) n++;
  return n;
}
