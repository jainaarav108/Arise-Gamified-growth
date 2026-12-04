// The `game` function: every player action goes through here.
// It loads the player's save, runs the shared engine, saves, and returns the new state.
// Players can't write their save directly, so XP can't be faked from the browser.
import { createClient } from 'npm:@supabase/supabase-js@2';
import * as E from '../_shared/game/engine.ts';
import * as G from '../_shared/game/gates.ts';
import * as T from '../_shared/game/track.ts';
import { STATS, type Assessment, type GameState, type GuildQuest, type ItemId, type Stat, type SystemEvent, type Tier } from '../_shared/game/types.ts';
import { Conflict, loadState, saveState } from '../_shared/persist.ts';
import { pushToPlayers } from '../_shared/push.ts';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

class BadRequest extends Error {}

const str = (v: unknown, max: number) => {
  if (typeof v !== 'string' || !v.trim() || v.length > max) throw new BadRequest('Invalid text');
  return v.trim();
};
const stat = (v: unknown): Stat => {
  if (!STATS.includes(v as Stat)) throw new BadRequest('Invalid stat');
  return v as Stat;
};
const ids = (v: unknown): string[] => {
  if (!Array.isArray(v) || v.length > 30 || v.some((x) => typeof x !== 'string' || x.length > 60)) throw new BadRequest('Invalid quest list');
  return [...new Set(v as string[])];
};

type Action = { action: string; args?: Record<string, unknown> };

const today = (state: GameState) => state.today?.date ?? E.dateKey(new Date(), state.player?.timezone);

const slotsArg = (v: unknown): Partial<Record<Stat, number>> => {
  if (!v || typeof v !== 'object') throw new BadRequest('Invalid plan');
  const out: Partial<Record<Stat, number>> = {};
  for (const s of STATS) {
    const n = Number((v as Record<string, unknown>)[s] ?? 0);
    if (!Number.isInteger(n) || n < 0 || n > E.PLAN_MAX_PER_STAT) throw new BadRequest('Invalid plan');
    out[s] = n;
  }
  return out;
};

const assessmentArg = (v: unknown): Assessment | undefined => {
  if (!v || typeof v !== 'object') return undefined;
  const a = v as Record<string, unknown>;
  const lvl = (k: string) => {
    const n = Number(a[k]);
    if (!Number.isInteger(n) || n < 0 || n > 3) throw new BadRequest('Invalid assessment');
    return n;
  };
  const opt = (k: string) => (a[k] === undefined || a[k] === null ? undefined : lvl(k));
  const num = (k: string, lo: number, hi: number) => {
    if (a[k] === undefined || a[k] === null || a[k] === '') return undefined;
    const n = Number(a[k]);
    if (!Number.isFinite(n) || n < lo || n > hi) throw new BadRequest('Invalid assessment');
    return Math.round(n);
  };
  const ms = Number(a.reactionMs);
  if (!Number.isFinite(ms) || ms < 100 || ms > 5000) throw new BadRequest('Invalid assessment');
  return {
    heightCm: num('heightCm', 100, 250),
    weightKg: num('weightKg', 25, 300),
    age: num('age', 10, 100),
    pushups: lvl('pushups'),
    pullups: opt('pullups'),
    strengthDays: opt('strengthDays'),
    run: lvl('run'),
    flexibility: opt('flexibility'),
    cardioDays: opt('cardioDays'),
    sleep: lvl('sleep'),
    energy: lvl('energy'),
    diet: opt('diet'),
    water: opt('water'),
    reading: lvl('reading'),
    math: lvl('math'),
    learning: opt('learning'),
    screen: lvl('screen'),
    reactionMs: Math.round(ms),
    focusMins: opt('focusMins'),
  };
};

function apply(state: GameState, { action, args = {} }: Action): { state: GameState; events: SystemEvent[] } {
  const none = (s: GameState) => ({ state: s, events: [] as SystemEvent[] });
  switch (action) {
    case 'load':
    case 'tick':
      return none(state);
    case 'awaken': {
      if (state.player) throw new BadRequest('Already awakened');
      const focus = Array.isArray(args.focus) ? (args.focus as string[]).filter((f) => ['body', 'mind', 'health', 'discipline', 'focus'].includes(f)) : [];
      return none(
        E.awaken(state, {
          name: str(args.name, 20),
          focus: focus as E.AwakenInput['focus'],
          hardMode: !!args.hardMode,
          questIds: ids(args.questIds ?? []),
          timezone: typeof args.timezone === 'string' ? args.timezone.slice(0, 64) : 'UTC',
          assessment: assessmentArg(args.assessment),
          plan: args.plan ? slotsArg(args.plan) : undefined,
          focusStats: E.cleanFocus(args.focusStats),
        }),
      );
    }
    case 'toggleQuest':
      return E.toggleQuest(state, str(args.id, 60));
    case 'clearPenalty':
      return E.clearPenalty(state);
    case 'allocate':
      return none(E.allocatePoint(state, stat(args.stat)));
    case 'setPlan':
      if (args.when !== 'now' && args.when !== 'next') throw new BadRequest('Invalid plan time');
      return none(E.setPlan(state, slotsArg(args.slots), args.when));
    case 'setFocus': {
      if (args.when !== 'now' && args.when !== 'next') throw new BadRequest('Invalid plan time');
      const f = E.cleanFocus(args.focus);
      if (!f.length) throw new BadRequest('Pick 1 or 2 focus stats');
      return none(E.setFocus(state, f, args.when));
    }
    case 'logRecord':
      return none(T.logRecord(state, str(args.id, 60), Number(args.value), today(state)));
    case 'removeRecordEntry':
      return none(T.removeRecordEntry(state, str(args.id, 60), Number(args.index)));
    case 'addCustomRecord': {
      const id = E.validId(args.id, 'rec') ? args.id : E.newId('rec');
      return none(T.addCustomRecord(state, str(args.name, 40), typeof args.unit === 'string' ? args.unit : 'reps', id));
    }
    case 'logGym':
      return none(T.logGym(state, str(args.id, 60), { weight: Number(args.weight), reps: Number(args.reps), sets: Number(args.sets) }, today(state)));
    case 'removeGymEntry':
      return none(T.removeGymEntry(state, str(args.id, 60), Number(args.index)));
    case 'addGymExercise': {
      const id = E.validId(args.id, 'gym') ? args.id : E.newId('gym');
      return none(T.addGymExercise(state, str(args.name, 40), typeof args.group === 'string' ? args.group : 'Other', id));
    }
    case 'toggleExcluded':
      return none(E.toggleExcluded(state, str(args.id, 60)));
    case 'claimGate': {
      const g = args.gate as E.GateReward | undefined; // looked up server-side, never trusted from the client
      if (!g) throw new BadRequest('Gate not found');
      return E.claimGateReward(state, g);
    }
    case 'setActiveQuests':
      return none(E.setActiveQuests(state, ids(args.ids)));
    case 'addCustomQuest': {
      const tier = args.tier as Tier;
      if (!['easy', 'normal', 'hard'].includes(tier)) throw new BadRequest('Invalid tier');
      if (state.customQuests.length >= 30) throw new BadRequest('Too many custom quests');
      const id = E.validId(args.id, 'custom') ? args.id : E.newId('custom');
      return none(E.addCustomQuest(state, { title: str(args.title, 40), detail: str(args.detail ?? 'Custom quest', 60), stat: stat(args.stat), tier }, id));
    }
    case 'removeCustomQuest':
      return none(E.removeCustomQuest(state, str(args.id, 60)));
    case 'setHardMode':
      if (!state.player) return none(state);
      return none({ ...state, player: { ...state.player, hardMode: !!args.on } });
    case 'setTimezone':
      if (!state.player) return none(state);
      return none({ ...state, player: { ...state.player, timezone: str(args.timezone, 64) } });
    case 'wipe':
      return none(E.EMPTY_STATE);
    case 'buyItem':
    case 'useItem': {
      const id = args.id as ItemId;
      if (!E.ITEM_IDS.includes(id)) throw new BadRequest('Unknown item');
      return action === 'buyItem' ? E.buyItem(state, id) : E.useItem(state, id);
    }
    case 'addReward': {
      const cost = Number(args.cost);
      if (!Number.isFinite(cost) || cost < 10 || cost > 100000) throw new BadRequest('Price must be 10–100000 Gold');
      const id = E.validId(args.id, 'reward') ? args.id : E.newId('reward');
      return none(E.addReward(state, str(args.title, 40), cost, id));
    }
    case 'removeReward':
      return none(E.removeReward(state, str(args.id, 60)));
    case 'buyReward':
      return E.buyReward(state, str(args.id, 60));
    case 'toggleGuildQuest': {
      const q = args.quest as GuildQuest | undefined; // looked up server-side, never trusted from the client
      if (!q) throw new BadRequest('Guild quest not found');
      return E.toggleGuildQuest(state, q);
    }
    default:
      throw new BadRequest(`Unknown action ${action}`);
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });
  const token = (req.headers.get('Authorization') ?? '').replace('Bearer ', '');
  const { data: auth } = await admin.auth.getUser(token);
  if (!auth?.user) return json({ error: 'Not signed in' }, 401);
  const uid = auth.user.id;

  let body: Action;
  try {
    body = await req.json();
  } catch {
    return json({ error: 'Bad JSON' }, 400);
  }

  if (body.action === 'gate') {
    try {
      return json(await currentGate(admin, uid));
    } catch (e) {
      console.error(e);
      return json({ error: 'Server error' }, 500);
    }
  }

  // a Gate reward: the Gate must be cleared, in your guild, and you must have helped
  if (body.action === 'claimGate') {
    const gateId = String(body.args?.id ?? '');
    const { data: m } = await admin.from('guild_members').select('guild_id').eq('player_id', uid).maybeSingle();
    const { data: g } = m
      ? await admin.from('gates').select('id, title, status, reward_xp, reward_gold').eq('id', gateId).eq('guild_id', m.guild_id).maybeSingle()
      : { data: null };
    if (!g || g.status !== 'cleared') return json({ error: 'That Gate is not cleared' }, 400);
    const { data: qs } = await admin.from('gate_quests').select('id, stat').eq('gate_id', g.id);
    const { data: mine } = await admin
      .from('gate_contributions')
      .select('quest_id, amount')
      .eq('player_id', uid)
      .in('quest_id', (qs ?? []).map((q) => q.id));
    const helped = (mine ?? []).filter((c) => c.amount > 0).map((c) => (qs ?? []).find((q) => q.id === c.quest_id)?.stat as Stat);
    if (!helped.length) return json({ error: 'Only hunters who helped clear the Gate get its reward' }, 400);
    body = { action: 'claimGate', args: { gate: { id: g.id, title: g.title, xp: g.reward_xp, gold: g.reward_gold, stats: [...new Set(helped)] } } };
  }

  // guild quests come from the database, not from the request
  if (body.action === 'toggleGuildQuest') {
    const id = String(body.args?.id ?? '');
    const { data: m } = await admin.from('guild_members').select('guild_id').eq('player_id', uid).maybeSingle();
    const { data: q } = m
      ? await admin.from('guild_quests').select('id, title, detail, stat, tier, active').eq('id', id).eq('guild_id', m.guild_id).maybeSingle()
      : { data: null };
    if (!q) return json({ error: 'Guild quest not found' }, 400);
    body = { action: body.action, args: { quest: q, retired: !q.active } };
  }

  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const prev = await loadState(admin, uid);
      let state: GameState = prev?.state ?? E.EMPTY_STATE;
      const events: SystemEvent[] = [];

      // close out any finished days first (midnight reset, penalties)
      if (state.player) {
        const r = E.tick(state);
        state = r.state;
        events.push(...r.events);
      }
      if (body.action === 'toggleGuildQuest' && body.args?.retired) {
        // a removed quest can still be undone today, but not newly completed
        const q = body.args.quest as GuildQuest;
        if (!state.today?.guildDone?.[q.id]) return json({ error: 'That guild quest was removed' }, 400);
      }
      const r = apply(state, body);
      state = r.state;
      events.push(...r.events);

      const changed = state !== (prev?.state ?? E.EMPTY_STATE);
      if (changed) await saveState(admin, uid, prev, state, events);
      return json({ state, events });
    } catch (e) {
      if (e instanceof Conflict) continue;
      if (e instanceof BadRequest) return json({ error: e.message }, 400);
      console.error(e);
      return json({ error: 'Server error' }, 500);
    }
  }
  return json({ error: 'Busy, try again' }, 409);
});

// ---------- Gates ----------
/** The guild's current Gate (opening one if today is a Gate day), its quests and everyone's effort. */
async function currentGate(admin: ReturnType<typeof createClient>, uid: string) {
  const { data: m } = await admin.from('guild_members').select('guild_id').eq('player_id', uid).maybeSingle();
  if (!m) return { gate: null };
  const guildId = m.guild_id as string;
  const now = new Date();
  const today = E.dateKey(now, 'UTC');

  // Gates past their time without being cleared have failed
  await admin.from('gates').update({ status: 'failed' }).eq('guild_id', guildId).eq('status', 'open').lt('closes_at', now.toISOString());

  const { data: open } = await admin.from('gates').select('id').eq('guild_id', guildId).eq('status', 'open').maybeSingle();
  if (!open && G.isGateDay(guildId, today)) {
    const { data: roster } = await admin.from('guild_members').select('player_id').eq('guild_id', guildId);
    const { data: profs } = await admin.from('profiles').select('id, level, today_date').in('id', (roster ?? []).map((r) => r.player_id));
    const weekAgo = E.addDays(today, -7);
    const active = (profs ?? []).filter((p) => (p.today_date ?? '') >= weekAgo);
    const pool = active.length ? active : profs ?? [];
    const avg = pool.reduce((n, p) => n + (p.level ?? 1), 0) / Math.max(1, pool.length);
    const plan = G.designGate(guildId, today, Math.max(1, active.length), avg);
    const { data: gate, error } = await admin
      .from('gates')
      .insert({
        guild_id: guildId,
        title: plan.title,
        rank: plan.rank,
        opened_on: today,
        opens_at: now.toISOString(),
        closes_at: new Date(now.getTime() + G.GATE_HOURS * 3_600_000).toISOString(),
        members: plan.members,
        reward_xp: plan.reward_xp,
        reward_gold: plan.reward_gold,
      })
      .select('id')
      .maybeSingle();
    // a guildmate may have opened today's Gate a moment ago (unique per guild per day): that's fine
    if (gate && !error) {
      await admin.from('gate_quests').insert(plan.quests.map((q) => ({ ...q, gate_id: gate.id })));
      const { data: me } = await admin.from('profiles').select('name').eq('id', uid).maybeSingle();
      await admin.from('activity').insert({ guild_id: guildId, player_id: uid, name: me?.name ?? 'Hunter', kind: 'gateOpened', payload: { title: plan.title, rank: plan.rank } });
      // tell the whole guild (devices that want Gate alerts)
      const members = (roster ?? []).map((r) => r.player_id as string);
      await pushToPlayers(admin, members, 'gate', {
        title: `A Gate opened: ${plan.title}`,
        body: `3 quests, ${G.GATE_HOURS} hours. Clear it with your guild for +${plan.reward_xp} XP.`,
        url: '/?tab=guild',
        tag: 'gate',
      }).catch((e) => console.error('gate push', e));
    }
  }

  // show the open Gate, or the latest one from the last 3 days (so a cleared Gate can be claimed)
  const { data: gate } = await admin
    .from('gates')
    .select('*')
    .eq('guild_id', guildId)
    .gte('opens_at', new Date(now.getTime() - 3 * 86_400_000).toISOString())
    .order('opens_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  const next = G.nextGateDay(guildId, E.addDays(today, gate?.status === 'open' ? 1 : 0));
  if (!gate) return { gate: null, next };
  const { data: quests } = await admin.from('gate_quests').select('*').eq('gate_id', gate.id).order('position');
  const { data: contributions } = await admin
    .from('gate_contributions')
    .select('quest_id, player_id, name, amount')
    .in('quest_id', (quests ?? []).map((q) => q.id));
  const save = await loadState(admin, uid);
  const helped = (contributions ?? []).some((c) => c.player_id === uid && c.amount > 0);
  const claimed = (save?.state.player?.claimedGates ?? []).includes(gate.id);
  return { gate, quests: quests ?? [], contributions: contributions ?? [], claimable: gate.status === 'cleared' && helped && !claimed, claimed, next };
}
