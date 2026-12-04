import { useEffect, useState } from 'react';
import { sfx } from '../fx';
import { useGuest } from '../lib/demo';
import { DEFAULT_PREFS, disablePush, enablePush, pushState, setPushPrefs, testPush, type PushKind, type PushState } from '../lib/push';
import { ONLINE } from '../lib/supabase';
import { useGame } from '../store';
import { Icon } from './icons';
import { SystemWindow } from './ui';

const KINDS: { id: PushKind; label: string; when: string }[] = [
  { id: 'morning', label: 'Daily Quest ready', when: '8:00 every morning' },
  { id: 'evening', label: 'Penalty Zone warning', when: '21:00, only if quests are left' },
  { id: 'gate', label: 'Gate opened', when: 'When your guild finds a Gate' },
  { id: 'weekly', label: 'Plan next week', when: 'Sunday 18:00, if not set' },
];

function useReminders() {
  const uid = useGame((s) => s.ownerId);
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    void pushState().then(setState).catch(() => setState({ kind: 'unsupported' }));
  }, []);
  const turnOn = async () => {
    if (!uid) return;
    setBusy(true);
    setMsg(null);
    try {
      const s = await enablePush(uid);
      setState(s);
      if (s.kind === 'on') sfx.system();
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return { uid, state, setState, busy, setBusy, msg, setMsg, turnOn };
}

/** The Reminders panel in System. */
export function RemindersCard() {
  const guest = useGuest((s) => s.guest);
  const r = useReminders();
  const { state } = r;

  let content: JSX.Element;
  if (!ONLINE || guest || !r.uid) content = <p className="text-base text-dim">Reminders need an account, so they can reach you even when the app is closed.</p>;
  else if (!state) content = <p className="text-dim">Checking this device…</p>;
  else if (state.kind === 'ios-install')
    content = (
      <p className="text-base text-ink/80">
        On iPhone, reminders work from the Home Screen app: in Safari tap <b className="text-white">Share</b> → <b className="text-white">Add to Home Screen</b>, open Arise from there, then turn them on here.
      </p>
    );
  else if (state.kind === 'unsupported') content = <p className="text-base text-dim">This browser can’t show notifications. Try Chrome on Android or the Home Screen app on iPhone.</p>;
  else if (state.kind === 'denied')
    content = <p className="text-base text-ink/80">Notifications are blocked for Arise. Allow them in your browser’s site settings, then come back here.</p>;
  else if (state.kind === 'off')
    content = (
      <>
        <p className="text-base text-ink/80">Get a nudge in the morning, a warning before the Penalty Zone, and an alert when your guild finds a Gate.</p>
        <button className="btn-solid mt-3 w-full" disabled={r.busy} onClick={r.turnOn}>
          <Icon name="bolt" size={16} /> {r.busy ? 'Turning on…' : 'Turn on reminders'}
        </button>
      </>
    );
  else
    content = (
      <>
        <ul className="space-y-1.5">
          {KINDS.map((k) => {
            const on = state.prefs[k.id];
            return (
              <li key={k.id}>
                <button
                  className="flex min-h-[52px] w-full items-center gap-3 rounded-[8px] bg-raised p-3 text-left ring-1 ring-white/[0.06]"
                  aria-pressed={on}
                  onClick={async () => {
                    sfx.tap();
                    const prefs = { ...state.prefs, [k.id]: !on };
                    r.setState({ kind: 'on', prefs });
                    await setPushPrefs(prefs);
                  }}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-white">{k.label}</span>
                    <span className="block text-sm text-dim">{k.when}</span>
                  </span>
                  <span className={`relative h-6 w-11 rounded-full transition-colors ${on ? 'bg-glow' : 'bg-white/15'}`}>
                    <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${on ? 'left-[22px]' : 'left-0.5'}`} />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            className="btn"
            disabled={r.busy}
            onClick={async () => {
              r.setBusy(true);
              try {
                const n = await testPush();
                r.setMsg(n ? 'Test sent. It should arrive in a few seconds.' : 'No device got it. Turn reminders off and on again.');
              } catch (e) {
                r.setMsg((e as Error).message);
              } finally {
                r.setBusy(false);
              }
            }}
          >
            Send a test
          </button>
          <button
            className="btn"
            onClick={async () => {
              await disablePush();
              r.setState({ kind: 'off' });
            }}
          >
            Turn off
          </button>
        </div>
      </>
    );

  return (
    <SystemWindow title="Reminders" right={state?.kind === 'on' ? <span className="pill bg-mana/10 text-mana ring-1 ring-mana/30">On</span> : null}>
      {content}
      {r.msg && <p className="mt-2 text-sm text-dim">{r.msg}</p>}
    </SystemWindow>
  );
}

const ASKED = 'arise-reminders-asked';

/** Asked once, after the first cleared Daily Quest: the moment reminders make the most sense. */
export function RemindersPrompt() {
  const guest = useGuest((s) => s.guest);
  const cleared = useGame((s) => !!s.today?.clearedBonusGiven);
  const r = useReminders();
  const [hidden, setHidden] = useState(() => {
    try {
      return localStorage.getItem(ASKED) === '1';
    } catch {
      return true;
    }
  });
  const dismiss = () => {
    setHidden(true);
    try {
      localStorage.setItem(ASKED, '1');
    } catch {
      /* fine */
    }
  };
  if (!ONLINE || guest || !r.uid || !cleared || hidden || r.state?.kind !== 'off') return null;
  return (
    <section className="rounded-[10px] bg-glow/10 p-4 ring-1 ring-glow/40">
      <p className="font-display text-base font-bold text-white">Never fall into the Penalty Zone by accident</p>
      <p className="mt-1 text-sm text-ink/80">Get a reminder at 21:00 when quests are left, plus a morning nudge and Gate alerts. Change them any time in System.</p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button className="btn" onClick={dismiss}>
          Not now
        </button>
        <button className="btn-solid" disabled={r.busy} onClick={async () => (await r.turnOn(), dismiss())}>
          Turn on
        </button>
      </div>
      {r.msg && <p className="mt-2 text-sm text-dim">{r.msg}</p>}
    </section>
  );
}

export { DEFAULT_PREFS };
