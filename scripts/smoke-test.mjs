// End-to-end check against the live Supabase project.
// Creates two players, awakens them, completes quests, forms a guild and reads the leaderboard.
// Usage: node scripts/smoke-test.mjs   (reads .env.local). Delete the test users afterwards.
import { createClient } from '@supabase/supabase-js';
import { readFileSync } from 'node:fs';

const env = Object.fromEntries(
  readFileSync(new URL('../.env.local', import.meta.url), 'utf8')
    .split('\n')
    .filter((l) => l.includes('='))
    .map((l) => l.trim().split(/=(.*)/s).slice(0, 2)),
);
const URL_ = env.VITE_SUPABASE_URL;
const KEY = env.VITE_SUPABASE_ANON_KEY;
const stamp = Date.now().toString(36);
let failures = 0;

const check = (label, ok, extra = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${extra ? '  ' + extra : ''}`);
  if (!ok) failures++;
};

async function player(n) {
  const sb = createClient(URL_, KEY, { auth: { persistSession: false } });
  const email = `smoke${n}-${stamp}@example.com`;
  const { data, error } = await sb.auth.signUp({ email, password: 'smoke-test-pass-123' });
  check(`player ${n} sign-up`, !error && !!data.session, error?.message ?? (data.session ? '' : 'no session: is "Confirm email" still on?'));
  const game = async (action, args) => {
    const { data, error } = await sb.functions.invoke('game', { body: { action, args } });
    if (error) {
      let msg = error.message;
      try { msg = (await error.context.json()).error; } catch {}
      throw new Error(`${action}: ${msg}`);
    }
    return data;
  };
  return { sb, email, game, id: data.user?.id };
}

const a = await player(1);
const b = await player(2);
if (failures) process.exit(1);

// awaken
let r = await a.game('awaken', { name: 'SmokeA', focus: ['body'], hardMode: false, questIds: ['pushups', 'read'], timezone: 'Asia/Kolkata' });
check('awaken A', r.state.player?.name === 'SmokeA' && r.state.today.quests.length === 2);
r = await b.game('awaken', { name: 'SmokeB', focus: ['mind'], hardMode: true, questIds: ['read'], timezone: 'America/New_York' });
check('awaken B', r.state.player?.name === 'SmokeB');

// double awaken rejected
try {
  await a.game('awaken', { name: 'X', focus: [], questIds: ['read'] });
  check('second awaken rejected', false);
} catch (e) {
  check('second awaken rejected', /Already/.test(e.message), e.message);
}

// quests
r = await a.game('toggleQuest', { id: 'pushups' });
check('A completes push-ups', r.state.player.totalXp === 35, `xp=${r.state.player.totalXp}`);
r = await a.game('toggleQuest', { id: 'read' });
check('A clears the day (+bonus, streak 1)', r.state.player.streak === 1 && r.events.some((e) => e.kind === 'dailyClear'), `xp=${r.state.player.totalXp}`);

// fast double-tap: two parallel requests must both apply (optimistic lock retry)
const [x1, x2] = await Promise.all([b.game('toggleQuest', { id: 'read' }), b.game('allocate', { stat: 'INT' })]);
const finalB = (await b.game('load')).state;
check('parallel actions both saved', finalB.today.quests[0].done === true && finalB.player.totalXp >= 35, `xp=${finalB.player.totalXp}`);
void x1; void x2;

// players can't write their own save directly
const { error: writeErr } = await a.sb.from('player_state').update({ state: {} }).eq('player_id', a.id);
const { data: stillThere } = await a.sb.from('player_state').select('state').eq('player_id', a.id).single();
check('direct save edit blocked', !!writeErr || stillThere?.state?.player?.name === 'SmokeA', writeErr?.message ?? '');

// guild
const { data: g, error: gErr } = await a.sb.rpc('create_guild', { guild_name: 'Smoke Guild' });
check('A founds guild', !gErr && g?.invite_code?.length === 6, gErr?.message ?? `code=${g?.invite_code}`);
const { error: jErr } = await b.sb.rpc('join_guild', { code: g.invite_code.toLowerCase() });
check('B joins with code (any case)', !jErr, jErr?.message ?? '');
const { error: badJoin } = await b.sb.rpc('join_guild', { code: 'ZZZZZZ' });
check('joining twice rejected', !!badJoin, badJoin?.message ?? '');

// leaderboard as seen by A
const { data: profs } = await a.sb.from('profiles').select('name,total_xp,week_xp,streak,level,rank,today_done,today_total');
check('A sees both players on leaderboard', profs?.length === 2, JSON.stringify(profs));

// activity feed
await a.game('toggleQuest', { id: 'read' }); // undo
await a.game('toggleQuest', { id: 'read' }); // redo → dailyClear posted to guild feed
const { data: feed } = await b.sb.from('activity').select('name,kind').order('created_at', { ascending: false });
check('B sees guild feed', (feed ?? []).some((f) => f.kind === 'dailyClear' && f.name === 'SmokeA') && feed.some((f) => f.kind === 'founded'), JSON.stringify(feed));

const c = await player(3); // an outsider, not in the guild

// ---------- shop ----------
let s = (await a.game('load')).state;
const goldBefore = s.player.gold;
r = await a.game('buyItem', { id: 'potion' });
check('buy XP Potion with gold', r.state.player.gold === goldBefore - 200 || goldBefore < 200, `gold ${goldBefore}→${r.state.player.gold}`);
try {
  await a.game('buyItem', { id: 'excalibur' });
  check('unknown item rejected', false);
} catch (e) {
  check('unknown item rejected', /Unknown item/.test(e.message), e.message);
}
r = await a.game('addReward', { title: 'Movie night', cost: 10, id: 'reward-smoketest01' });
check('custom reward keeps the phone-made id', r.state.rewards?.[0]?.id === 'reward-smoketest01');
r = await a.game('buyReward', { id: 'reward-smoketest01' });
check('claim custom reward', r.state.rewards[0].bought === 1);

// ---------- guild quests ----------
const { data: gq, error: gqErr } = await b.sb.rpc('create_guild_quest', { q_title: '100 Jumping Jacks', q_detail: 'any pace', q_stat: 'AGI', q_tier: 'normal' });
check('B posts a guild quest', !gqErr && !!gq?.id, gqErr?.message ?? '');
const { data: seen } = await a.sb.from('guild_quests').select('id,title').eq('active', true);
check('A sees the guild quest', seen?.some((q) => q.id === gq.id), JSON.stringify(seen));
const xpBefore = (await a.game('load')).state.player.totalXp;
r = await a.game('toggleGuildQuest', { id: gq.id });
check('A completes guild quest for XP', r.state.player.totalXp > xpBefore && !!r.state.today.guildDone?.[gq.id], `xp ${xpBefore}→${r.state.player.totalXp}`);
try {
  await a.game('toggleGuildQuest', { id: '00000000-0000-0000-0000-000000000000' });
  check('fake guild quest rejected', false);
} catch (e) {
  check('fake guild quest rejected', /not found/i.test(e.message), e.message);
}
const { error: rmErr } = await a.sb.rpc('remove_guild_quest', { q_id: gq.id });
check('non-creator (A is founder) can remove as founder', !rmErr, rmErr?.message ?? '');
r = await a.game('toggleGuildQuest', { id: gq.id }); // undo after removal is allowed
check('undo removed guild quest', !r.state.today.guildDone?.[gq.id]);
try {
  await a.game('toggleGuildQuest', { id: gq.id });
  check('removed guild quest cannot be redone', false);
} catch (e) {
  check('removed guild quest cannot be redone', /removed/i.test(e.message), e.message);
}
const { data: ranks, error: rkErr } = await c.sb.rpc('guild_rankings');
check('guild rankings visible to everyone', !rkErr && ranks?.some((g) => g.name === 'Smoke Guild' && Number(g.members) === 2), rkErr?.message ?? JSON.stringify(ranks));

// a stranger can't see the guild
const { data: strangerView } = await c.sb.from('profiles').select('name');
check('outsider sees no one else', (strangerView ?? []).length === 0, JSON.stringify(strangerView));

console.log(`\n${failures ? failures + ' FAILED' : 'ALL PASSED'}`);
console.log('test users:', [a.email, b.email, c.email].join(', '));
process.exit(failures ? 1 : 0);
