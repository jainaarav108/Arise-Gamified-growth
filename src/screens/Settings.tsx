import { RemindersCard } from '../components/Reminders';
import { WeeklyPlanCard } from '../components/WeeklyPlan';
import { endDemo, useGuest } from '../lib/demo';
import { Icon } from '../components/icons';
import { useEffect, useRef, useState } from 'react';
import { ONLINE, supabase } from '../lib/supabase';
import { music } from '../music';
import { StatTag, STAT_INFO, SystemWindow } from '../components/ui';
import { sfx } from '../fx';
import { allTemplates } from '../game/engine';
import { TIER_REWARD } from '../game/quests';
import type { GameState, Stat, Tier } from '../game/types';
import { STATS } from '../game/types';
import { useGame } from '../store';

function QuestManager() {
  const state = useGame();
  const { activeQuestIds, setActiveQuests, addCustomQuest, removeCustomQuest, toggleExcluded } = state;
  const planMode = !!state.plan;
  const excluded = state.excludedQuestIds ?? [];
  const isOn = (id: string) => (planMode ? !excluded.includes(id) : activeQuestIds.includes(id));
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [detail, setDetail] = useState('');
  const [stat, setStat] = useState<Stat>('STR');
  const [tier, setTier] = useState<Tier>('normal');
  const templates = [...allTemplates(state)].sort((a, b) => STATS.indexOf(a.stat) - STATS.indexOf(b.stat));

  const toggle = (id: string) => {
    sfx.tap();
    if (planMode) toggleExcluded(id);
    else setActiveQuests(activeQuestIds.includes(id) ? activeQuestIds.filter((x) => x !== id) : [...activeQuestIds, id]);
  };

  return (
    <SystemWindow
      title={planMode ? 'Quest pool' : 'Daily Quests'}
      right={<span className="font-display text-xs text-glow2">{templates.filter((t) => isOn(t.id)).length} ON</span>}
    >
      <p className="mb-2 text-sm text-dim">
        {planMode
          ? 'The quests the System rotates through each day, per your plan. Turn off any you can’t do. Your own quests join the rotation too.'
          : 'Changes apply right away. Quests you already finished today stay counted.'}
      </p>
      <div className="max-h-[45vh] space-y-1.5 overflow-y-auto pr-1">
        {templates.map((t) => {
          const on = isOn(t.id);
          return (
            <div key={t.id} className={`chip flex items-center gap-2 py-1.5 ${on ? 'border-glow bg-glow/15' : 'border-edge/60 bg-void/30'}`}>
              <button className="flex flex-1 items-center justify-between gap-2 text-left" onClick={() => toggle(t.id)}>
                <span className={`text-base ${on ? 'text-white' : 'text-dim'}`}>
                  {on ? <Icon name="check" size={14} className="-mt-0.5 mr-1 inline text-glow" /> : null}
                  {t.title}
                  {t.custom && <span className="ml-1 text-xs text-mana">CUSTOM</span>}
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  <StatTag stat={t.stat} />
                  <span className="text-xs text-glow2">+{TIER_REWARD[t.tier].xp}</span>
                </span>
              </button>
              {t.custom && (
                <button className="px-1 text-danger" onClick={() => removeCustomQuest(t.id)} aria-label="Delete custom quest">
                  ✕
                </button>
              )}
            </div>
          );
        })}
      </div>

      {!adding ? (
        <button className="btn mt-3 w-full" onClick={() => setAdding(true)}>
          + Create custom quest
        </button>
      ) : (
        <div className="mt-3 space-y-2 rounded border border-edge p-3">
          <input className="field" placeholder="Quest name (e.g. Practice guitar 30 min)" maxLength={40} value={title} onChange={(e) => setTitle(e.target.value)} />
          <input className="field" placeholder="Details (optional)" maxLength={60} value={detail} onChange={(e) => setDetail(e.target.value)} />
          <div className="flex flex-wrap gap-1.5">
            {STATS.map((s) => (
              <button key={s} onClick={() => setStat(s)} className={`chip px-2 py-1 text-sm ${stat === s ? 'border-glow bg-glow/15' : 'border-edge'}`}>
                <span className={STAT_INFO[s].color}>{s}</span>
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
            <button
              className="btn-solid flex-1"
              disabled={!title.trim()}
              onClick={() => {
                addCustomQuest({ title: title.trim(), detail: detail.trim() || 'Custom quest', stat, tier });
                setTitle('');
                setDetail('');
                setAdding(false);
              }}
            >
              Add
            </button>
          </div>
        </div>
      )}
    </SystemWindow>
  );
}

function MusicControls() {
  const [on, setOn] = useState(music.enabled);
  const [vol, setVol] = useState(music.volume);
  return (
    <div className="space-y-2">
      <label className="flex items-center justify-between gap-3">
        <span>
          <span className="block font-display text-sm font-bold tracking-wider text-white">MUSIC</span>
          <span className="text-sm text-dim">Original battle-theme loop. Pauses when you leave the app.</span>
        </span>
        <input
          type="checkbox"
          className="h-6 w-6 accent-sky-500"
          checked={on}
          onChange={(e) => {
            music.unlock();
            music.setEnabled(e.target.checked);
            setOn(e.target.checked);
          }}
        />
      </label>
      {on && (
        <label className="flex items-center gap-3">
          <span className="text-sm text-dim">Volume</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={vol}
            className="flex-1 accent-sky-500"
            onChange={(e) => {
              const v = Number(e.target.value);
              music.setVolume(v);
              setVol(v);
            }}
          />
        </label>
      )}
      <p className="text-xs text-dim">iPhone: music and sounds are silent while the ring/silent switch is on silent.</p>
    </div>
  );
}

function Account() {
  const [email, setEmail] = useState<string | null>(null);
  const syncError = useGame((s) => s.syncError);
  useEffect(() => {
    supabase?.auth.getUser().then(({ data }) => setEmail(data.user?.email ?? null));
  }, []);
  if (!supabase) return null;
  return (
    <SystemWindow title="Account">
      <p className="text-base text-ink/80">
        Signed in as <b className="text-white">{email ?? '…'}</b>
      </p>
      {syncError && <p className="mt-1 text-sm text-danger">Last sync problem: {syncError}</p>}
      <button className="btn mt-3 w-full" onClick={() => supabase!.auth.signOut()}>
        Sign out
      </button>
    </SystemWindow>
  );
}

export default function Settings() {
  const player = useGame((s) => s.player)!;
  const setHardMode = useGame((s) => s.setHardMode);
  const importSave = useGame((s) => s.importSave);
  const wipe = useGame((s) => s.wipe);
  const guest = useGuest((s) => s.guest);
  const [muted, setMuted] = useState(() => localStorage.getItem('arise-muted') === '1');
  const [confirmWipe, setConfirmWipe] = useState(false);
  const [msg, setMsg] = useState('');
  const file = useRef<HTMLInputElement>(null);

  const exportSave = () => {
    const s = useGame.getState();
    const data: GameState = { player: s.player, activeQuestIds: s.activeQuestIds, customQuests: s.customQuests, today: s.today, history: s.history, log: s.log };
    const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `arise-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const onImport = async (f: File) => {
    try {
      const data = JSON.parse(await f.text()) as GameState;
      if (!data.player || !Array.isArray(data.activeQuestIds)) throw new Error('bad file');
      importSave(data);
      setMsg('Backup restored.');
    } catch {
      setMsg('That file is not an Arise backup.');
    }
  };

  return (
    <div className="space-y-4">
      {guest && (
        <SystemWindow title="Demo mode" right={<span className="pill bg-gold/10 text-gold ring-1 ring-gold/30">Guest</span>}>
          <p className="text-base text-ink/80">You are playing a demo hunter saved on this device. Start fresh to begin your own Awakening{ONLINE ? ' or sign in' : ''}.</p>
          <button className="btn mt-3 w-full" onClick={() => endDemo()}>
            Leave demo and start fresh
          </button>
        </SystemWindow>
      )}
      <RemindersCard />
      <WeeklyPlanCard />
      <QuestManager />

      <SystemWindow title="System Settings">
        <div className="space-y-3">
          <label className="flex items-center justify-between gap-3">
            <span>
              <span className="block font-display text-sm font-bold tracking-wider text-danger">HARD MODE</span>
              <span className="text-sm text-dim">Failing a day also costs XP (you can level down).</span>
            </span>
            <input type="checkbox" className="h-6 w-6 accent-rose-500" checked={player.hardMode} onChange={(e) => setHardMode(e.target.checked)} />
          </label>
          <label className="flex items-center justify-between gap-3">
            <span>
              <span className="block font-display text-sm font-bold tracking-wider text-white">SOUND</span>
              <span className="text-sm text-dim">System chimes and level-up sounds.</span>
            </span>
            <input
              type="checkbox"
              className="h-6 w-6 accent-sky-500"
              checked={!muted}
              onChange={(e) => {
                localStorage.setItem('arise-muted', e.target.checked ? '0' : '1');
                setMuted(!e.target.checked);
              }}
            />
          </label>
          <MusicControls />
        </div>
      </SystemWindow>

      <SystemWindow title="Install on your phone">
        <p className="text-base">
          <b className="text-white">iPhone:</b> open this page in <b>Safari</b> → tap <b>Share</b> → <b>Add to Home Screen</b>.
        </p>
        <p className="mt-2 text-base">
          <b className="text-white">Android:</b> open in <b>Chrome</b> → tap <b>⋮</b> → <b>Install app</b> (or Add to Home screen).
        </p>
      </SystemWindow>

      <Account />

      <SystemWindow title="Save data">
        <p className="mb-3 text-sm text-dim">
          {ONLINE ? 'Your progress is saved online. Export keeps a copy on this device too.' : 'Your progress is saved on this device only. Export a backup to be safe.'}
        </p>
        <div className="flex gap-2">
          <button className="btn flex-1" onClick={exportSave}>
            Export
          </button>
          {!ONLINE && (
            <button className="btn flex-1" onClick={() => file.current?.click()}>
              Import
            </button>
          )}
          <input ref={file} type="file" accept="application/json" className="hidden" onChange={(e) => e.target.files?.[0] && onImport(e.target.files[0])} />
        </div>
        {msg && <p className="mt-2 text-sm text-glow2">{msg}</p>}
        {!confirmWipe ? (
          <button className="btn mt-3 w-full !border-danger/60 !text-danger" onClick={() => setConfirmWipe(true)}>
            Reset Player
          </button>
        ) : (
          <div className="mt-3 rounded border border-danger/60 p-3">
            <p className="text-base text-rose-200">
              This permanently erases your level, stats, streak and history{ONLINE ? ' everywhere, including the leaderboard' : ' on this device'}. It can't be undone.
            </p>
            <div className="mt-2 flex gap-2">
              <button className="btn flex-1" onClick={() => setConfirmWipe(false)}>
                Keep
              </button>
              <button className="btn flex-1 !border-danger !bg-danger/25 !text-white" onClick={wipe}>
                Erase
              </button>
            </div>
          </div>
        )}
      </SystemWindow>
      <p className="pb-2 text-center font-display text-xs tracking-widest text-dim">ARISE v0.2 · MILESTONE 2</p>
    </div>
  );
}
