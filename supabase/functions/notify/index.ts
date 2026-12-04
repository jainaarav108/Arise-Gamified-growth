// `notify`: reminders by push notification.
//  - Every 15 minutes (pg_cron, header x-cron-secret = NOTIFY_SECRET): checks each device's local time and sends
//      08:00  "Your Daily Quest is ready"
//      21:00  "N quests left. 3 hours before the Penalty Zone"   (only if today isn't cleared)
//      Sun 18:00  "Pick next week's focus"                       (only if it isn't set)
//    each at most once a day per device.
//  - From the app (signed in, body {"test": true}): sends a test notification to the caller's devices.
// Guild Gate alerts are sent by the `game` function when a Gate opens.
import { createClient } from 'npm:@supabase/supabase-js@2';
import * as E from '../_shared/game/engine.ts';
import type { GameState } from '../_shared/game/types.ts';
import { type PushRow, sendPush } from '../_shared/push.ts';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

/** Local hour, date and weekday (0 = Sunday) in a timezone. */
function localTime(tz: string, now: Date) {
  try {
    const parts = Object.fromEntries(
      new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', hourCycle: 'h23', weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit' })
        .formatToParts(now)
        .map((p) => [p.type, p.value]),
    );
    return { hour: Number(parts.hour), date: `${parts.year}-${parts.month}-${parts.day}`, sunday: parts.weekday === 'Sun' };
  } catch {
    return localTime('UTC', now);
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

  let body: { test?: boolean } = {};
  try {
    body = await req.json();
  } catch {
    /* cron sends {} */
  }

  // a test from the app: only to the caller's own devices
  if (body.test) {
    const token = (req.headers.get('Authorization') ?? '').replace('Bearer ', '');
    const { data: auth } = await admin.auth.getUser(token);
    if (!auth?.user) return json({ error: 'Not signed in' }, 401);
    const { data } = await admin.from('push_subscriptions').select('*').eq('player_id', auth.user.id);
    let sent = 0;
    for (const row of (data ?? []) as PushRow[])
      if (await sendPush(admin, row, { title: 'Reminders are on', body: 'The System will warn you before the Penalty Zone.', url: '/', tag: 'test' })) sent++;
    return json({ devices: data?.length ?? 0, sent });
  }

  const secret = Deno.env.get('NOTIFY_SECRET');
  if (!secret || req.headers.get('x-cron-secret') !== secret) return json({ error: 'forbidden' }, 403);

  const now = new Date();
  const { data: subs, error } = await admin.from('push_subscriptions').select('*');
  if (error) return json({ error: error.message }, 500);
  const rows = (subs ?? []) as PushRow[];
  const players = [...new Set(rows.map((r) => r.player_id))];
  const { data: saves } = players.length ? await admin.from('player_state').select('player_id, state').in('player_id', players) : { data: [] };
  const stateOf = new Map((saves ?? []).map((s) => [s.player_id as string, s.state as GameState]));

  let sent = 0;
  for (const row of rows) {
    const raw = stateOf.get(row.player_id);
    if (!raw?.player) continue;
    const t = localTime(row.timezone || raw.player.timezone || 'UTC', now);
    // bring the save to today in memory (not saved): a new day may not have started yet
    const s = E.tick(raw, now).state;
    const quests = s.today?.quests ?? [];
    const left = quests.filter((q) => !q.done).length;
    const sealed = E.isSealed(s.today);
    const due: { kind: string; title: string; body: string; url: string }[] = [];

    if (t.hour === 8 && row.prefs.morning !== false && row.sent.morning !== t.date)
      due.push({
        kind: 'morning',
        title: sealed ? 'Penalty Zone' : 'Your Daily Quest is ready',
        body: sealed ? 'Your quests are sealed. Survive the penalty quest first.' : `${quests.length} quests today. Clear them all to keep your ${s.player!.streak}-day streak.`,
        url: '/',
      });
    if (t.hour === 21 && row.prefs.evening !== false && row.sent.evening !== t.date && !s.today?.clearedBonusGiven && quests.length)
      due.push({
        kind: 'evening',
        title: `${left} quest${left === 1 ? '' : 's'} left`,
        body: 'About 3 hours before midnight. Finish them or enter the Penalty Zone.',
        url: '/',
      });
    if (t.sunday && t.hour === 18 && row.prefs.weekly !== false && row.sent.weekly !== t.date && E.needsWeeklyPlan(s, t.date))
      due.push({ kind: 'weekly', title: 'Plan next week', body: 'Pick up to 2 stats to boost. Your level-ups follow your training.', url: '/' });

    if (!due.length) continue;
    const mark = { ...row.sent };
    for (const d of due) {
      if (await sendPush(admin, row, { title: d.title, body: d.body, url: d.url, tag: d.kind })) sent++;
      mark[d.kind] = t.date;
    }
    await admin.from('push_subscriptions').update({ sent: mark }).eq('endpoint', row.endpoint);
  }
  return json({ devices: rows.length, sent });
});
