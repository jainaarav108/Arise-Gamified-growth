/**
 * Push reminders: turn them on for this device, change which ones arrive, send a test, turn off.
 * The device's push address is stored in Supabase (push_subscriptions); the `notify` function sends.
 */
import { VAPID_PUBLIC_KEY } from '../config';
import { deviceTimezone } from '../game/engine';
import { supabase } from './supabase';

export type PushKind = 'morning' | 'evening' | 'gate' | 'weekly';
export type Prefs = Record<PushKind, boolean>;
export const DEFAULT_PREFS: Prefs = { morning: true, evening: true, gate: true, weekly: true };

export type PushState =
  | { kind: 'unsupported' }
  | { kind: 'ios-install' } // iPhone: only works from the Home Screen app
  | { kind: 'denied' }
  | { kind: 'off' }
  | { kind: 'on'; prefs: Prefs };

const ios = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
const standalone = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

export function pushSupported(): boolean {
  return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

function keyBytes(b64: string): Uint8Array {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

async function registration() {
  const reg = await navigator.serviceWorker.getRegistration();
  return reg ?? (await navigator.serviceWorker.ready);
}

/** Where this device stands. */
export async function pushState(): Promise<PushState> {
  if (ios() && !standalone()) return { kind: 'ios-install' };
  if (!pushSupported()) return { kind: 'unsupported' };
  if (Notification.permission === 'denied') return { kind: 'denied' };
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (!sub || !supabase) return { kind: 'off' };
  const { data } = await supabase.from('push_subscriptions').select('prefs').eq('endpoint', sub.endpoint).maybeSingle();
  if (!data) return { kind: 'off' };
  return { kind: 'on', prefs: { ...DEFAULT_PREFS, ...(data.prefs as Partial<Prefs>) } };
}

/** Ask permission, subscribe this device and save it. */
export async function enablePush(playerId: string): Promise<PushState> {
  if (!supabase) throw new Error('Reminders need an account');
  if (ios() && !standalone()) return { kind: 'ios-install' };
  if (!pushSupported()) return { kind: 'unsupported' };
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return perm === 'denied' ? { kind: 'denied' } : { kind: 'off' };
  const reg = await registration();
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID_PUBLIC_KEY) }));
  const json = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
  const { error } = await supabase.from('push_subscriptions').upsert(
    { endpoint: json.endpoint, player_id: playerId, p256dh: json.keys.p256dh, auth: json.keys.auth, timezone: deviceTimezone() ?? 'UTC', prefs: DEFAULT_PREFS },
    { onConflict: 'endpoint' },
  );
  if (error) throw new Error(error.message);
  return { kind: 'on', prefs: DEFAULT_PREFS };
}

/** Choose which reminders this device gets. */
export async function setPushPrefs(prefs: Prefs) {
  const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
  if (!sub || !supabase) return;
  await supabase.from('push_subscriptions').update({ prefs }).eq('endpoint', sub.endpoint);
}

/** Stop reminders on this device. */
export async function disablePush() {
  const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
  if (!sub) return;
  if (supabase) await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
  await sub.unsubscribe();
}

/** Send a test notification to every device of this account. */
export async function testPush(): Promise<number> {
  if (!supabase) return 0;
  const { data, error } = await supabase.functions.invoke('notify', { body: { test: true } });
  if (error) throw new Error('Could not send the test');
  return (data as { sent: number }).sent ?? 0;
}
