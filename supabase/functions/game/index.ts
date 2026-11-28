// The `game` function: every player action goes through here.
// It loads the player's save, runs the shared engine, saves, and returns the new state.
// Players can't write their save directly, so XP can't be faked from the browser.
import { createClient } from 'npm:@supabase/supabase-js@2';
import * as E from '../_shared/game/engine.ts';
import { STATS, type GameState, type GuildQuest, type ItemId, type Stat, type SystemEvent, type Tier } from '../_shared/game/types.ts';
import { Conflict, loadState, saveState } from '../_shared/persist.ts';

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
          questIds: ids(args.questIds),
          timezone: typeof args.timezone === 'string' ? args.timezone.slice(0, 64) : 'UTC',
        }),
      );
    }
    case 'toggleQuest':
      return E.toggleQuest(state, str(args.id, 60));
    case 'clearPenalty':
      return E.clearPenalty(state);
    case 'allocate':
      return none(E.allocatePoint(state, stat(args.stat)));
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
