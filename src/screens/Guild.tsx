import { Icon } from '../components/icons';
import { GateCard } from '../components/GateCard';
import { Podium } from '../components/Podium';
import { useGate } from '../lib/useGate';
import { endDemo } from '../lib/demo';
import { levelInfo, rankForLevel } from '../game/engine';
import { useCallback, useEffect, useRef, useState } from 'react';
import { RankBadge, STAT_INFO, SystemWindow } from '../components/ui';
import { TIER_REWARD } from '../game/quests';
import { STATS, type Stat, type Tier } from '../game/types';
import { useGuildQuests } from '../lib/useGuildQuests';
import { sfx } from '../fx';
import { dateKey, weekStart } from '../game/engine';
import type { Rank } from '../game/types';
import { supabase, type ActivityRow, type GuildRow, type ProfileRow } from '../lib/supabase';
import { useGame } from '../store';

type Board = 'all' | 'week' | 'streak';

function ago(iso: string) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

function feedText(a: ActivityRow) {
  const p = a.payload as Record<string, number | string>;
  switch (a.kind) {
    case 'founded':
      return { icon: 'guild', text: 'founded the guild', cls: 'text-glow2' };
    case 'joined':
      return { icon: 'guild', text: 'joined the guild', cls: 'text-glow2' };
    case 'levelUp':
      return { icon: 'bolt', text: `reached Level ${p.level}`, cls: 'text-glow2' };
    case 'rankUp':
      return { icon: 'trophy', text: `ranked up to ${p.rank}-Rank`, cls: 'text-gold' };
    case 'dailyClear':
      return { icon: 'flame', text: `cleared the Daily Quest · ${p.streak}-day streak`, cls: 'text-emerald-300' };
    case 'guildQuest':
      return { icon: 'STR', text: 'completed guild quest "' + p.title + '" · +' + p.xp + ' XP', cls: 'text-mana' };
    case 'guildQuestPosted':
      return { icon: 'scroll', text: 'posted a guild quest: "' + p.title + '"', cls: 'text-mana' };
    case 'shieldUsed':
      return { icon: 'shield', text: 'was saved by a Streak Shield', cls: 'text-emerald-300' };
    case 'gateOpened':
      return { icon: 'lock', text: `found a Gate: ${p.title}`, cls: 'text-gold' };
    case 'gateCleared':
      return { icon: 'trophy', text: `struck the last blow: ${p.title} is cleared`, cls: 'text-mana' };
    case 'penalty':
      return { icon: 'warn', text: `fell into the Penalty Zone${Number(p.brokenStreak) ? ` · lost a ${p.brokenStreak}-day streak` : ''}`, cls: 'text-danger' };
    default:
      return { icon: '·', text: a.kind, cls: 'text-dim' };
  }
}

function NoGuild({ onDone }: { onDone: () => void }) {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const run = async (fn: 'create_guild' | 'join_guild', args: Record<string, string>) => {
    if (!supabase) return;
    sfx.tap();
    setBusy(true);
    setErr('');
    const { error } = await supabase.rpc(fn, args);
    setBusy(false);
    if (error) setErr(error.message);
    else {
      sfx.system();
      onDone();
    }
  };

  return (
    <div className="space-y-4">
      <SystemWindow title="Join a Guild">
        <p className="mb-3 text-base text-ink/80">Got an invite code from a friend? Enter it here.</p>
        <div className="flex gap-2">
          <input
            className="field flex-1 text-center font-display uppercase tracking-[0.4em]"
            maxLength={6}
            placeholder="CODE"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
          />
          <button className="btn-solid" disabled={busy || code.trim().length !== 6} onClick={() => run('join_guild', { code })}>
            Join
          </button>
        </div>
      </SystemWindow>
      <SystemWindow title="Found a Guild">
        <p className="mb-3 text-base text-ink/80">Start a guild and share its code with your friends.</p>
        <div className="flex gap-2">
          <input className="field flex-1" maxLength={30} placeholder="Guild name" value={name} onChange={(e) => setName(e.target.value)} />
          <button className="btn-solid" disabled={busy || !name.trim()} onClick={() => run('create_guild', { guild_name: name })}>
            Create
          </button>
        </div>
      </SystemWindow>
      {err && <p className="text-center text-base text-danger">{err}</p>}
    </div>
  );
}

export default function Guild() {
  const me = useGame((s) => s.ownerId);
  const [guild, setGuild] = useState<GuildRow | null | undefined>(undefined);
  const [roster, setRoster] = useState<string[]>([]);
  const [profiles, setProfiles] = useState<ProfileRow[]>([]);
  const [feed, setFeed] = useState<ActivityRow[]>([]);
  const [board, setBoard] = useState<Board>('all');
  const [copied, setCopied] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>();

  const load = useCallback(async () => {
    if (!supabase || !me) return;
    const { data: m } = await supabase.from('guild_members').select('guild_id').eq('player_id', me).maybeSingle();
    if (!m) {
      setGuild(null);
      return;
    }
    const [g, r, p, f] = await Promise.all([
      supabase.from('guilds').select('*').eq('id', m.guild_id).single(),
      supabase.from('guild_members').select('player_id').eq('guild_id', m.guild_id),
      supabase.from('profiles').select('*'),
      supabase.from('activity').select('*').eq('guild_id', m.guild_id).order('created_at', { ascending: false }).limit(30),
    ]);
    setGuild((g.data as GuildRow) ?? null);
    setRoster((r.data ?? []).map((x) => x.player_id as string));
    setProfiles((p.data as ProfileRow[]) ?? []);
    setFeed((f.data as ActivityRow[]) ?? []);
  }, [me]);

  useEffect(() => {
    void load();
    if (!supabase) return;
    const refresh = () => {
      clearTimeout(timer.current);
      timer.current = setTimeout(() => void load(), 400);
    };
    const ch = supabase
      .channel('guild-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, refresh)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'activity' }, refresh)
      .subscribe();
    return () => {
      clearTimeout(timer.current);
      void supabase!.removeChannel(ch);
    };
  }, [load]);

  if (!supabase) {
    return (
      <SystemWindow title="Guild" right={<span className="font-display text-xs text-dim">SEALED</span>}>
        <p className="text-lg text-white">The Guild needs the online server.</p>
        <p className="mt-1 text-base text-dim">This copy of Arise is running in local mode.</p>
      </SystemWindow>
    );
  }
  if (!me) return <DemoGuild />;
  if (guild === undefined) return <p className="pt-10 text-center font-display text-xs tracking-widest text-glow2">LOADING GUILD…</p>;
  if (guild === null) return <NoGuild onDone={load} />;

  const today = dateKey();
  const thisWeek = weekStart(today);
  const members = profiles.filter((p) => roster.includes(p.id));
  const waiting = roster.length - members.length;
  const score = (p: ProfileRow) => (board === 'all' ? p.total_xp : board === 'week' ? (p.week_start === thisWeek ? p.week_xp : 0) : p.streak);
  const sorted = [...members].sort((a, b) => score(b) - score(a) || b.total_xp - a.total_xp);
  const unit = board === 'streak' ? 'days' : 'XP';

  const share = async () => {
    sfx.tap();
    const text = `Join my guild "${guild.name}" on Arise. Code: ${guild.invite_code}\n${location.origin}`;
    try {
      if (navigator.share) await navigator.share({ title: 'Join my Arise guild', text });
      else {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
    } catch {
      /* share sheet closed */
    }
  };

  return (
    <div className="space-y-4">
      <SystemWindow title={guild.name} right={<span className="font-display text-xs text-dim">{roster.length} / 20</span>}>
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-xs uppercase tracking-widest text-dim">Invite code</div>
            <div className="glow-text font-display text-3xl font-bold tracking-[0.3em] text-white">{guild.invite_code}</div>
          </div>
          <button className="btn" onClick={share}>
            {copied ? 'Copied' : 'Invite'}
          </button>
        </div>
      </SystemWindow>

      <GuildGate />

      <SystemWindow title="Leaderboard">
        <div className="mb-3 grid grid-cols-3 gap-1.5">
          {(
            [
              ['all', 'All-time'],
              ['week', 'This week'],
              ['streak', 'Streak'],
            ] as [Board, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => (sfx.tap(), setBoard(id))}
              className={`min-h-[40px] rounded-[6px] font-display text-[11px] font-bold uppercase tracking-wider transition-colors ${board === id ? 'bg-glow text-void' : 'bg-raised text-dim hover:text-ink'}`}
            >
              {label}
            </button>
          ))}
        </div>
        {sorted.length >= 2 && (
          <div className="mb-3">
            <Podium top={sorted.slice(0, 3).map((p) => ({ id: p.id, name: p.name, rank: p.rank as Rank, score: score(p), unit, me: p.id === me }))} />
          </div>
        )}
        <ol className="space-y-2">
          {sorted.map((p, i) => {
            const isMe = p.id === me;
            const todayKnown = p.today_date === today;
            return (
              <li key={p.id} className={`flex items-center gap-3 rounded-[6px] p-2 ring-1 ${isMe ? 'bg-glow/10 ring-glow/50' : 'bg-raised ring-white/[0.05]'}`}>
                <span className={`w-5 text-center font-display text-lg font-bold ${i === 0 ? 'text-gold' : i === 1 ? 'text-ink/80' : i === 2 ? 'text-amber-600' : 'text-dim'}`}>{i + 1}</span>
                <RankBadge rank={p.rank as Rank} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-display text-sm font-bold tracking-wider text-white">
                    {p.name}
                    {isMe && <span className="ml-1 text-[10px] text-glow2">YOU</span>}
                  </span>
                  <span className="block text-xs text-dim">
                    LV {p.level} · <Icon name="flame" size={12} className="-mt-0.5 inline text-orange-300" /> {p.streak}{p.guild_quests_done ? ' · ' + p.guild_quests_done + ' guild quests' : ''}
                    {todayKnown && p.today_total > 0 && (
                      <span className={p.today_done === p.today_total ? ' text-emerald-300' : ''}>
                        {' '}
                        · today {p.today_done}/{p.today_total}
                      </span>
                    )}
                  </span>
                </span>
                <span className="text-right font-display text-sm font-bold text-glow2">
                  {score(p)} <span className="text-[10px] text-dim">{unit}</span>
                </span>
              </li>
            );
          })}
        </ol>
        {waiting > 0 && <p className="mt-2 text-sm text-dim">{waiting} member{waiting > 1 ? 's' : ''} still awakening…</p>}
        {roster.length === 1 && <p className="mt-2 text-sm text-dim">You're alone here. Tap Invite and send the code to your friends.</p>}
      </SystemWindow>

      <GuildQuestBoard ownerId={guild.owner_id} />
      <GuildRankings />

      <SystemWindow title="Guild Feed">
        {feed.length === 0 && <p className="text-dim">Nothing yet.</p>}
        <ul className="space-y-2">
          {feed.map((a) => {
            const f = feedText(a);
            return (
              <li key={a.id} className="flex items-start gap-2 text-base leading-snug">
                <span className={`w-5 shrink-0 text-center ${f.cls}`}><Icon name={f.icon} size={16} className="mx-auto" /></span>
                <span className="flex-1">
                  <b className="text-white">{a.name}</b> <span className="text-ink/80">{f.text}</span>
                </span>
                <span className="shrink-0 text-xs text-dim">{ago(a.created_at)}</span>
              </li>
            );
          })}
        </ul>
      </SystemWindow>

      {!confirmLeave ? (
        <button className="btn w-full !border-danger/50 !text-danger" onClick={() => setConfirmLeave(true)}>
          Leave guild
        </button>
      ) : (
        <div className="sys-window danger p-3">
          <p className="text-base text-rose-200">Leave {guild.name}? Your progress stays; you just won't be on this leaderboard. You can rejoin with the code.</p>
          <div className="mt-2 flex gap-2">
            <button className="btn flex-1" onClick={() => setConfirmLeave(false)}>
              Stay
            </button>
            <button
              className="btn flex-1 !border-danger !bg-danger/25 !text-white"
              onClick={async () => {
                await supabase!.rpc('leave_guild');
                setConfirmLeave(false);
                void load();
              }}
            >
              Leave
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function GuildQuestBoard({ ownerId }: { ownerId: string }) {
  const me = useGame((s) => s.ownerId);
  const { quests, reload } = useGuildQuests();
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [detail, setDetail] = useState('');
  const [stat, setStat] = useState<Stat>('STR');
  const [tier, setTier] = useState<Tier>('normal');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const post = async () => {
    setBusy(true);
    setErr('');
    const { error } = await supabase!.rpc('create_guild_quest', { q_title: title.trim(), q_detail: detail.trim(), q_stat: stat, q_tier: tier });
    setBusy(false);
    if (error) {
      sfx.error();
      setErr(error.message);
      return;
    }
    sfx.guild();
    setTitle('');
    setDetail('');
    setAdding(false);
    void reload();
  };
  const remove = async (id: string) => {
    const { error } = await supabase!.rpc('remove_guild_quest', { q_id: id });
    if (error) setErr(error.message);
    void reload();
  };

  return (
    <SystemWindow title="Guild Quests" right={<span className="font-display text-xs text-dim">{quests.length} / 10</span>}>
      <p className="mb-3 text-sm text-dim">Post a challenge for the whole guild. Everyone sees it under their Daily Quest and can do it once a day for bonus XP.</p>
      <ul className="space-y-2">
        {quests.map((q) => (
          <li key={q.id} className="flex items-center gap-2 rounded border border-mana/30 bg-raised p-2.5">
            <div className="min-w-0 flex-1">
              <div className="truncate text-base font-semibold text-white">{q.title}</div>
              <div className="text-xs text-dim">
                <span className={STAT_INFO[q.stat].color}>{q.stat}</span> · {q.tier} · +{TIER_REWARD[q.tier].xp} XP · by {q.creator_name}
              </div>
            </div>
            {(q.created_by === me || ownerId === me) && (
              <button className="px-1 text-danger/70" aria-label={`Remove ${q.title}`} onClick={() => remove(q.id)}>
                ✕
              </button>
            )}
          </li>
        ))}
      </ul>
      {adding ? (
        <div className="mt-3 space-y-2 rounded border border-edge p-3">
          <input className="field" maxLength={40} placeholder="Quest (e.g. 100 Jumping Jacks)" value={title} onChange={(e) => setTitle(e.target.value)} />
          <input className="field" maxLength={60} placeholder="Details (optional)" value={detail} onChange={(e) => setDetail(e.target.value)} />
          <div className="flex flex-wrap gap-1.5">
            {STATS.map((x) => (
              <button key={x} onClick={() => setStat(x)} className={`chip px-2 py-1 text-sm ${stat === x ? 'border-glow bg-glow/15' : 'border-edge'}`}>
                <span className={STAT_INFO[x].color}>{x}</span>
              </button>
            ))}
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {(['easy', 'normal', 'hard'] as Tier[]).map((t) => (
              <button key={t} onClick={() => setTier(t)} className={`chip py-1 text-center text-sm uppercase ${tier === t ? 'border-glow bg-glow/15' : 'border-edge'}`}>
                {t} <span className="text-glow2">+{TIER_REWARD[t].xp}</span>
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <button className="btn flex-1" onClick={() => setAdding(false)}>
              Cancel
            </button>
            <button className="btn-solid flex-1" disabled={busy || !title.trim()} onClick={post}>
              Post
            </button>
          </div>
        </div>
      ) : (
        quests.length < 10 && (
          <button className="btn mt-3 w-full" onClick={() => setAdding(true)}>
            + Post a guild quest
          </button>
        )
      )}
      {err && <p className="mt-2 text-sm text-danger">{err}</p>}
    </SystemWindow>
  );
}

interface RankingRow {
  guild_id: string;
  name: string;
  members: number;
  week_xp: number;
  total_xp: number;
  is_mine: boolean;
}

function GuildRankings() {
  const [rows, setRows] = useState<RankingRow[] | null>(null);
  const [mode, setMode] = useState<'week' | 'all'>('week');
  useEffect(() => {
    let live = true;
    const load = () =>
      supabase!.rpc('guild_rankings').then(({ data }) => {
        if (live) setRows((data as RankingRow[]) ?? []);
      });
    void load();
    const t = setInterval(load, 60_000);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, []);
  const sorted = [...(rows ?? [])].sort((a, b) => (mode === 'week' ? b.week_xp - a.week_xp : b.total_xp - a.total_xp));
  return (
    <SystemWindow title="Guild Rankings" right={<span className="font-display text-xs text-dim">ALL GUILDS</span>}>
      <div className="mb-3 grid grid-cols-2 gap-1.5">
        {(
          [
            ['week', 'This week'],
            ['all', 'All-time'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => (sfx.tab(), setMode(id))}
            className={`rounded border py-1.5 font-display text-[11px] font-bold uppercase tracking-wider ${mode === id ? 'border-glow bg-glow/15 text-glow2' : 'border-edge text-dim'}`}
          >
            {label}
          </button>
        ))}
      </div>
      {!rows && <p className="text-dim">Loading…</p>}
      <ol className="space-y-2">
        {sorted.map((g, i) => (
          <li key={g.guild_id} className={`flex items-center gap-3 rounded border p-2 ${g.is_mine ? 'border-glow/60 bg-glow/10' : 'border-edge/60 bg-void/30'}`}>
            <span className={`w-5 text-center font-display text-lg font-bold ${i === 0 ? 'text-gold' : i === 1 ? 'text-ink/80' : i === 2 ? 'text-amber-600' : 'text-dim'}`}>{i + 1}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-display text-sm font-bold tracking-wider text-white">
                {g.name}
                {g.is_mine && <span className="ml-1 text-[10px] text-glow2">YOURS</span>}
              </span>
              <span className="block text-xs text-dim">
                {g.members} member{Number(g.members) === 1 ? '' : 's'}
              </span>
            </span>
            <span className="font-display text-sm font-bold text-glow2">
              {mode === 'week' ? g.week_xp : g.total_xp} <span className="text-[10px] text-dim">XP</span>
            </span>
          </li>
        ))}
      </ol>
      <p className="mt-2 text-sm text-dim">Every member's XP counts toward the guild, so guild quests help your whole guild climb.</p>
    </SystemWindow>
  );
}

/** Guest view: what a guild looks like, with sample hunters, and the way in. */
function DemoGuild() {
  const player = useGame((s) => s.player);
  const myXp = player?.totalXp ?? 0;
  const myRank = rankForLevel(levelInfo(myXp).level);
  const sample: { id: string; name: string; rank: Rank; score: number; streak: number; me?: boolean }[] = [
    { id: 'a', name: 'Kai', rank: 'D', score: 2140, streak: 18 },
    { id: 'me', name: player?.name ?? 'You', rank: myRank, score: myXp, streak: player?.streak ?? 0, me: true },
    { id: 'b', name: 'Riya', rank: 'E', score: 1180, streak: 4 },
    { id: 'c', name: 'Arjun', rank: 'E', score: 760, streak: 2 },
  ].sort((x, y) => y.score - x.score) as never;
  const feed = [
    { icon: 'flame', text: 'Kai cleared the Daily Quest · 18-day streak', cls: 'text-mana' },
    { icon: 'STR', text: 'Riya completed guild quest "100 Push-ups" · +66 XP', cls: 'text-mana' },
    { icon: 'warn', text: 'Arjun fell into the Penalty Zone', cls: 'text-danger' },
  ];
  return (
    <div className="space-y-4">
      <GuildGate />
      <SystemWindow title="The Night Shift" right={<span className="pill bg-gold/10 text-gold ring-1 ring-gold/30">Demo guild</span>}>
        <Podium top={sample.slice(0, 3).map((p) => ({ ...p, unit: 'XP' }))} />
        <ol className="mt-3 space-y-2">
          {sample.map((p, i) => (
            <li key={p.id} className={`flex items-center gap-3 rounded-[6px] p-2 ring-1 ${p.me ? 'bg-glow/10 ring-glow/50' : 'bg-raised ring-white/[0.05]'}`}>
              <span className="w-5 text-center font-display text-lg font-bold text-dim">{i + 1}</span>
              <RankBadge rank={p.rank} size="sm" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-display text-sm font-bold tracking-wider text-white">
                  {p.name}
                  {p.me && <span className="ml-1 text-[10px] text-glow">YOU</span>}
                </span>
                <span className="block text-xs text-dim">
                  <Icon name="flame" size={12} className="-mt-0.5 inline text-orange-300" /> {p.streak} day streak
                </span>
              </span>
              <span className="num text-sm font-bold text-glow">{p.score.toLocaleString()}</span>
            </li>
          ))}
        </ol>
      </SystemWindow>
      <SystemWindow title="Guild Feed">
        <ul className="space-y-2">
          {feed.map((f) => (
            <li key={f.text} className="flex items-center gap-2 text-base text-ink/85">
              <span className={f.cls}>
                <Icon name={f.icon} size={16} />
              </span>
              {f.text}
            </li>
          ))}
        </ul>
      </SystemWindow>
      <SystemWindow title="Found your guild">
        <p className="text-base text-dim">Real guilds share a live leaderboard, a feed and quests you set for each other. Create an account and invite your friends with a code.</p>
        <button className="btn-solid mt-4 w-full" onClick={() => endDemo()}>
          Create account <Icon name="arrow" size={16} />
        </button>
        <p className="mt-2 text-center text-sm text-dim">This ends the demo and clears its save.</p>
      </SystemWindow>
    </div>
  );
}

/** The guild's Gate: shared quests everyone chips in on. */
function GuildGate() {
  const { view, error, contribute, claim, me } = useGate();
  if (view === undefined) return <div className="sys-window h-28 animate-pulse" />;
  return (
    <div>
      <GateCard view={view} me={me} onContribute={contribute} onClaim={claim} />
      {error && <p className="mt-2 text-sm text-danger">{error}</p>}
    </div>
  );
}
