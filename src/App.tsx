import { motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import EventPopup from './components/EventPopup';
import { Icon } from './components/icons';
import { feedback, sfx } from './fx';
import { levelInfo, nextRank, rankForLevel } from './game/engine';
import type { SystemEvent } from './game/types';
import { sendToPenaltyZone, startDemo, useGuest } from './lib/demo';
import { ONLINE, supabase } from './lib/supabase';
import Auth from './screens/Auth';
import Awakening from './screens/Awakening';
import Guild from './screens/Guild';
import Landing from './screens/Landing';
import Quests from './screens/Quests';
import Settings from './screens/Settings';
import Shop from './screens/Shop';
import './music';
import Status from './screens/Status';
import Track from './screens/Track';
import { useGame } from './store';

// On *.embarko.app the host shows its own badge in the bottom-left corner; lift the dock above it.
const BADGE = typeof location !== 'undefined' && location.hostname.endsWith('embarko.app') ? 46 : 0;

type Tab = 'quests' | 'status' | 'track' | 'guild' | 'shop' | 'settings';
const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'quests', label: 'Quests', icon: 'quests' },
  { id: 'status', label: 'Status', icon: 'status' },
  { id: 'track', label: 'Track', icon: 'track' },
  { id: 'guild', label: 'Guild', icon: 'guild' },
  { id: 'shop', label: 'Shop', icon: 'shop' },
  { id: 'settings', label: 'System', icon: 'system' },
];

function Splash({ text }: { text: string }) {
  return (
    <div className="grid h-full place-items-center">
      <div className="text-center">
        <h1 className="glow-text animate-pulse font-display text-4xl font-bold tracking-[0.3em] text-white">ARISE</h1>
        <p className="mt-3 font-display text-xs tracking-[0.25em] text-dim">{text}</p>
      </div>
    </div>
  );
}

export default function App() {
  const player = useGame((s) => s.player);
  const loaded = useGame((s) => s.loaded);
  const sync = useGame((s) => s.sync);
  const tick = useGame((s) => s.tick);
  const reload = useGame((s) => s.reload);
  const setUser = useGame((s) => s.setUser);
  const penalty = useGame((s) => !!s.today?.penalty && !s.today.penalty.done);
  const guest = useGuest((s) => s.guest);
  const [tab, setTab] = useState<Tab>(() => {
    const t = new URLSearchParams(location.search).get('tab') as Tab | null;
    return t && ['quests', 'status', 'track', 'guild', 'shop', 'settings'].includes(t) ? t : 'quests';
  });
  const [auth, setAuth] = useState<'checking' | 'in' | 'out'>(ONLINE ? 'checking' : 'in');
  const [entry, setEntry] = useState<'landing' | 'auth' | 'awaken'>('landing');

  // sign-in state (online mode). A guest stays local until they sign in.
  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      setAuth(data.session ? 'in' : 'out');
      if (data.session || !useGuest.getState().guest) void setUser(data.session?.user.id ?? null);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      setAuth(session ? 'in' : 'out');
      if (session) useGuest.setState({ guest: false });
      if (session || !useGuest.getState().guest) void setUser(session?.user.id ?? null);
    });
    return () => sub.subscription.unsubscribe();
  }, [setUser]);

  // popups can ask for a tab ("See my stats")
  useEffect(() => {
    const on = (e: Event) => setTab((e as CustomEvent<Tab>).detail);
    window.addEventListener('arise:tab', on);
    return () => window.removeEventListener('arise:tab', on);
  }, []);

  // recording helpers: ?demo=levelup | rankup | penalty | clear | survived | zone
  useEffect(() => {
    if (!player) return;
    const q = new URLSearchParams(location.search).get('demo');
    if (!q) return;
    history.replaceState(null, '', location.pathname);
    if (q === 'zone' && useGuest.getState().guest) return void sendToPenaltyZone();
    const lvl = levelInfo(player.totalXp).level;
    const ev: Record<string, SystemEvent> = {
      levelup: { kind: 'levelUp', level: lvl, points: 3 },
      rankup: { kind: 'rankUp', rank: nextRank(lvl)?.rank ?? rankForLevel(lvl) },
      penalty: { kind: 'penalty', missedDays: 1, xpLost: 0, brokenStreak: player.streak || 6 },
      clear: { kind: 'dailyClear', xp: 55, gold: 25, streak: player.streak || 7 },
      survived: { kind: 'penaltyCleared' },
    };
    const e = ev[q];
    if (e) {
      feedback([e]);
      useGame.setState((s) => ({ events: [...s.events, e] }));
    }
  }, [!!player]); // eslint-disable-line react-hooks/exhaustive-deps

  // Penalty Zone tints the whole app
  useEffect(() => {
    document.documentElement.dataset.zone = penalty ? 'penalty' : '';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', penalty ? '#0b0608' : '#07090d');
  }, [penalty]);

  // midnight reset: check on open, every 30s, and when the app comes back to the foreground
  useEffect(() => {
    if (!player) return;
    tick();
    const t = setInterval(tick, 30_000);
    const onVis = () => {
      if (document.visibilityState !== 'visible') return;
      if (ONLINE && !useGuest.getState().guest) void reload();
      else tick();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [player?.createdAt, tick, reload]); // eslint-disable-line react-hooks/exhaustive-deps

  const demo = () => (startDemo(), setTab('quests'));

  if (!guest) {
    if (auth === 'checking') return <Splash text="CONNECTING TO THE SYSTEM" />;
    if (auth === 'out') {
      if (entry === 'auth') return <Auth onBack={() => setEntry('landing')} />;
      return <Landing onDemo={demo} secondary={{ label: 'Sign in or create account', onClick: () => setEntry('auth') }} />;
    }
  }

  if (!player) {
    if (!loaded) return <Splash text="LOADING PLAYER DATA" />;
    // local mode without a save: offer the demo first
    if (!ONLINE && entry === 'landing') return <Landing onDemo={demo} secondary={{ label: 'Start my own Awakening', onClick: () => setEntry('awaken') }} />;
    return (
      <>
        <Awakening />
        <EventPopup />
      </>
    );
  }

  const status = guest
    ? { text: 'DEMO', cls: 'text-gold bg-gold/10 ring-gold/30', spin: false }
    : !ONLINE
      ? { text: 'LOCAL', cls: 'text-dim bg-white/5 ring-white/10', spin: false }
      : sync === 'error'
        ? { text: 'SYNC FAILED', cls: 'text-danger bg-danger/10 ring-danger/30', spin: false }
        : sync === 'saving' || sync === 'loading'
          ? { text: 'SYNCING', cls: 'text-gold bg-gold/10 ring-gold/30', spin: true }
          : { text: 'ONLINE', cls: 'text-glow bg-glow/10 ring-glow/25', spin: false };

  return (
    <div className="mx-auto flex h-full max-w-md flex-col">
      <header className="safe-top flex items-center justify-between px-4 pb-2">
        <h1 className="font-display text-base font-bold tracking-[0.4em] text-white">ARISE</h1>
        <button
          onClick={() => ONLINE && !guest && reload()}
          className={`pill min-h-[32px] ring-1 ${status.cls}`}
          aria-label={`Sync status: ${status.text}`}
        >
          {status.text === 'ONLINE' || status.spin ? <Icon name="sync" size={12} className={status.spin ? 'animate-spin' : ''} /> : null}
          {status.text}
        </button>
      </header>

      {/* keyed by tab: each tab gets a fresh scroll area, so it always opens at the top */}
      <main key={tab} className="flex-1 overflow-y-auto px-4 pt-1" style={{ paddingBottom: `calc(var(--dock-h) + env(safe-area-inset-bottom) + ${20 + BADGE}px)` }}>
        {/* the new tab fades in; the old one is removed at once (no exit wait, which could stall) */}
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          >
            {tab === 'quests' && <Quests />}
            {tab === 'status' && <Status />}
            {tab === 'track' && <Track />}
            {tab === 'guild' && <Guild />}
            {tab === 'shop' && <Shop />}
            {tab === 'settings' && <Settings />}
          </motion.div>
      </main>

      {/* floating dock */}
      <nav
        className="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-md px-3"
        style={{ paddingBottom: `calc(max(env(safe-area-inset-bottom), 10px) + ${BADGE}px)` }}
        aria-label="Main"
      >
        <div className="grid grid-cols-6 items-center rounded-2xl bg-[#0c1119]/90 px-1 shadow-dock ring-1 ring-white/[0.07] backdrop-blur-xl" style={{ height: 'var(--dock-h)' }}>
          {TABS.map((t) => {
            const on = tab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => {
                  if (!on) sfx.tab();
                  setTab(t.id);
                }}
                aria-current={on ? 'page' : undefined}
                className={`relative flex h-full flex-col items-center justify-center gap-1 transition-colors active:scale-95 ${on ? 'text-glow' : 'text-dim hover:text-ink'}`}
              >
                <span className={`grid h-9 w-12 place-items-center rounded-[10px] transition-colors ${on ? 'bg-glow/15' : ''}`}>
                  <Icon name={t.icon} size={22} />
                </span>
                <span className="font-display text-[9.5px] font-semibold uppercase tracking-[0.1em]">{t.label}</span>
                {on && <motion.span layoutId="tabline" className="absolute bottom-1 h-[3px] w-5 rounded-full bg-glow" />}
              </button>
            );
          })}
        </div>
      </nav>
      <EventPopup />
    </div>
  );
}
