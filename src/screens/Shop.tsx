import { Icon } from '../components/icons';
import { useState } from 'react';
import { SystemWindow } from '../components/ui';
import { sfx } from '../fx';
import { ITEMS, ITEM_IDS, isSealed, itemCount } from '../game/engine';
import type { ItemId } from '../game/types';
import { useGame } from '../store';

function GoldBar() {
  const gold = useGame((s) => s.player!.gold);
  return (
    <div className="sys-window flex items-center justify-between px-4 py-3">
      <span className="font-display text-xs uppercase tracking-[0.25em] text-dim">Your Gold</span>
      <span className="font-display text-2xl font-bold text-gold" style={{ textShadow: '0 0 12px rgba(255,201,77,.6)' }}>
        <Icon name="coin" size={22} className="-mt-1 inline" /> {gold}
      </span>
    </div>
  );
}

function SystemShop() {
  const player = useGame((s) => s.player)!;
  const today = useGame((s) => s.today);
  const buyItem = useGame((s) => s.buyItem);
  const useItem = useGame((s) => s.useItem);
  const [confirm, setConfirm] = useState<ItemId | null>(null);

  const canUse = (id: ItemId) => {
    if (id === 'potion') return (today?.boost ?? 1) <= 1;
    if (id === 'pass') return isSealed(today);
    if (id === 'elixir') return true;
    return false; // shield is automatic
  };
  const useLabel = (id: ItemId) =>
    id === 'shield' ? 'Auto' : id === 'potion' && (today?.boost ?? 1) > 1 ? 'Active' : id === 'pass' && !isSealed(today) ? 'No penalty' : 'Use';

  return (
    <SystemWindow title="System Shop">
      <ul className="space-y-2.5">
        {ITEM_IDS.map((id) => {
          const it = ITEMS[id];
          const owned = itemCount(player, id);
          const afford = player.gold >= it.cost;
          return (
            <li key={id} className="rounded border border-edge bg-raised p-3">
              <div className="flex items-start gap-3">
                <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-[6px] text-2xl ring-1 ${RARITY[id]}`}><Icon name={id} size={22} /></span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-display text-sm font-bold tracking-wider text-white">{it.name}</span>
                    <span className="shrink-0 text-xs text-dim">Owned: {owned}</span>
                  </div>
                  <p className="text-sm leading-snug text-dim">{it.desc}</p>
                </div>
              </div>
              <div className="mt-2 flex gap-2">
                {confirm === id ? (
                  <>
                    <button className="btn flex-1 !py-1.5" onClick={() => setConfirm(null)}>
                      Cancel
                    </button>
                    <button
                      className="btn-solid flex-1 !py-1.5"
                      onClick={() => {
                        buyItem(id);
                        setConfirm(null);
                      }}
                    >
                      Pay {it.cost} G
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      className="btn flex-1 !border-gold/60 !py-1.5 !text-gold"
                      disabled={!afford}
                      onClick={() => (sfx.tap(), setConfirm(id))}
                    >
                      <Icon name="coin" size={13} className="-mt-0.5 inline" /> {it.cost}
                    </button>
                    <button className="btn flex-1 !py-1.5" disabled={owned <= 0 || !canUse(id)} onClick={() => useItem(id)}>
                      {useLabel(id)}
                    </button>
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {(player.inventory?.shield ?? 0) > 0 && <p className="mt-3 text-sm text-emerald-300"><Icon name="shield" size={14} className="-mt-0.5 inline" /> {player.inventory!.shield} Streak Shield ready. It triggers by itself if you fail a day.</p>}
    </SystemWindow>
  );
}

function Rewards() {
  const rewards = useGame((s) => s.rewards ?? []);
  const gold = useGame((s) => s.player!.gold);
  const addReward = useGame((s) => s.addReward);
  const removeReward = useGame((s) => s.removeReward);
  const buyReward = useGame((s) => s.buyReward);
  const [title, setTitle] = useState('');
  const [cost, setCost] = useState('300');
  const [adding, setAdding] = useState(false);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [claimed, setClaimed] = useState<string | null>(null);

  return (
    <SystemWindow title="My Rewards">
      <p className="mb-3 text-sm text-dim">Treat yourself, but only with Gold you earned. Add real-life rewards and buy them when you can afford them.</p>
      {rewards.length === 0 && !adding && <p className="mb-3 text-base text-ink/80">No rewards yet. Try "1 hour of gaming = 500" or "Cheat meal = 1500".</p>}
      <ul className="space-y-2">
        {rewards.map((r) => (
          <li key={r.id} className="flex items-center gap-2 rounded border border-edge bg-raised p-2.5">
            <div className="min-w-0 flex-1">
              <div className="truncate text-lg font-semibold text-white">{r.title}</div>
              <div className="text-xs text-dim">
                {claimed === r.id ? <span className="text-emerald-300">Claimed! Enjoy it.</span> : r.bought ? `Claimed ${r.bought}×` : 'Not claimed yet'}
              </div>
            </div>
            {confirm === r.id ? (
              <>
                <button className="px-2 text-sm text-dim" onClick={() => setConfirm(null)}>
                  ✕
                </button>
                <button
                  className="btn-solid !px-3 !py-1.5"
                  onClick={() => {
                    buyReward(r.id);
                    setConfirm(null);
                    setClaimed(r.id);
                    setTimeout(() => setClaimed(null), 2500);
                  }}
                >
                  Pay {r.cost}
                </button>
              </>
            ) : (
              <>
                <button className="btn !border-gold/60 !px-3 !py-1.5 !text-gold" disabled={gold < r.cost} onClick={() => (sfx.tap(), setConfirm(r.id))}>
                  <Icon name="coin" size={13} className="-mt-0.5 inline" /> {r.cost}
                </button>
                <button className="px-1 text-danger/70" aria-label={`Delete ${r.title}`} onClick={() => removeReward(r.id)}>
                  ✕
                </button>
              </>
            )}
          </li>
        ))}
      </ul>
      {adding ? (
        <div className="mt-3 space-y-2 rounded border border-edge p-3">
          <input className="field" maxLength={40} placeholder="Reward (e.g. 1 hour of gaming)" value={title} onChange={(e) => setTitle(e.target.value)} />
          <div className="flex items-center gap-2">
            <Icon name="coin" size={16} className="text-gold" />
            <input className="field" inputMode="numeric" placeholder="Price in Gold" value={cost} onChange={(e) => setCost(e.target.value.replace(/\D/g, '').slice(0, 6))} />
          </div>
          <div className="flex gap-2">
            <button className="btn flex-1" onClick={() => setAdding(false)}>
              Cancel
            </button>
            <button
              className="btn-solid flex-1"
              disabled={!title.trim() || Number(cost) < 10}
              onClick={() => {
                addReward(title.trim(), Number(cost));
                setTitle('');
                setAdding(false);
              }}
            >
              Add
            </button>
          </div>
          <p className="text-xs text-dim">You earn roughly 100–200 Gold on a full day of quests.</p>
        </div>
      ) : (
        <button className="btn mt-3 w-full" onClick={() => setAdding(true)}>
          + Add a reward
        </button>
      )}
    </SystemWindow>
  );
}

const RARITY: Record<string, string> = {
  potion: 'bg-white/5 text-ink ring-white/20',
  shield: 'bg-glow/10 text-glow ring-glow/40',
  pass: 'bg-cobalt/15 text-[#8aa8ff] ring-cobalt/50',
  elixir: 'bg-gold/10 text-gold ring-gold/50',
};

export default function Shop() {
  return (
    <div className="space-y-4">
      <GoldBar />
      <SystemShop />
      <Rewards />
    </div>
  );
}
