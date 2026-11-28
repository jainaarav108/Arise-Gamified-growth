import { useState } from 'react';
import { Icon } from '../components/icons';
import { SystemWindow } from '../components/ui';
import { sfx } from '../fx';
import { supabase } from '../lib/supabase';

export default function Auth({ onBack }: { onBack?: () => void }) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signup');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; bad: boolean } | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    sfx.tap();
    setBusy(true);
    setMsg(null);
    const creds = { email: email.trim(), password };
    const { data, error } = mode === 'signup' ? await supabase.auth.signUp(creds) : await supabase.auth.signInWithPassword(creds);
    setBusy(false);
    if (error) {
      setMsg({ text: friendly(error.message), bad: true });
    } else if (mode === 'signup' && !data.session) {
      setMsg({ text: 'Account created. Check your email to confirm it, then sign in.', bad: false });
      setMode('signin');
    }
    // on success the auth listener in App takes over
  };

  return (
    <div className="safe-top safe-bottom mx-auto flex min-h-full max-w-md flex-col justify-center gap-6 px-4 py-6">
      {onBack && (
        <button onClick={onBack} className="btn self-start !px-3" aria-label="Back">
          <Icon name="arrow" size={16} className="rotate-180" /> Back
        </button>
      )}
      <h1 className="glow-text text-center font-display text-5xl font-bold tracking-[0.3em] text-white">ARISE</h1>
      <SystemWindow title={mode === 'signup' ? 'Register Player' : 'Player Login'}>
        <p className="mb-4 text-base text-ink/80">
          {mode === 'signup'
            ? 'Create an account so your progress is saved online and your guild can see you on the leaderboard.'
            : 'Welcome back, Player.'}
        </p>
        <form onSubmit={submit} className="space-y-3">
          <input className="field" type="email" autoComplete="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <input
            className="field"
            type="password"
            autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
            placeholder={mode === 'signup' ? 'Password (6+ characters)' : 'Password'}
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          <button className="btn-solid w-full" disabled={busy}>
            {busy ? 'Connecting…' : mode === 'signup' ? 'Create account' : 'Sign in'}
          </button>
        </form>
        {msg && <p className={`mt-3 text-base ${msg.bad ? 'text-danger' : 'text-mana'}`}>{msg.text}</p>}
        <button
          className="mt-4 w-full text-center text-base min-h-[44px] text-glow underline-offset-4 hover:underline"
          onClick={() => {
            setMode(mode === 'signup' ? 'signin' : 'signup');
            setMsg(null);
          }}
        >
          {mode === 'signup' ? 'Already have an account? Sign in' : 'New here? Create an account'}
        </button>
      </SystemWindow>
    </div>
  );
}

function friendly(m: string) {
  if (/invalid login/i.test(m)) return 'Wrong email or password.';
  if (/already registered/i.test(m)) return 'That email already has an account. Sign in instead.';
  if (/rate limit/i.test(m)) return 'Too many attempts. Wait a minute and try again.';
  return m;
}
