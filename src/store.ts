/**
 * App state. Two modes:
 * - Local (no Supabase keys): the engine runs on the device, save in localStorage.
 * - Online (signed in): every action runs instantly on the device for snappy UI,
 *   then goes to the server `game` function, whose result replaces the local copy.
 *   The server is the source of truth; the local copy is just a cache.
 */
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import * as E from './game/engine';
import * as T from './game/track';
import type { GameState, GuildQuest, ItemId, QuestTemplate, Stat, SystemEvent } from './game/types';
import { feedback } from './fx';
import { callGame, ONLINE } from './lib/supabase';

type SyncStatus = 'idle' | 'saving' | 'error' | 'loading';

interface Store extends GameState {
  events: SystemEvent[];
  /** Signed-in user id (online mode). The cached save belongs to this user. */
  ownerId: string | null;
  sync: SyncStatus;
  syncError: string | null;
  loaded: boolean;

  setUser: (uid: string | null) => Promise<void>;
  reload: () => Promise<void>;
  awaken: (input: E.AwakenInput) => void;
  tick: () => void;
  toggleQuest: (id: string) => void;
  clearPenalty: () => void;
  allocate: (s: Stat) => void;
  setActiveQuests: (ids: string[]) => void;
  setPlan: (slots: Partial<Record<Stat, number>>, when: 'now' | 'next') => void;
  setFocus: (focus: Stat[], when: 'now' | 'next') => void;
  toggleExcluded: (id: string) => void;
  logRecord: (id: string, value: number) => void;
  removeRecordEntry: (id: string, index: number) => void;
  addCustomRecord: (name: string, unit: string) => void;
  logGym: (id: string, entry: { weight: number; reps: number; sets: number }) => void;
  removeGymEntry: (id: string, index: number) => void;
  addGymExercise: (name: string, group: string) => string;
  claimGate: (gate: E.GateReward) => void;
  addCustomQuest: (q: Omit<QuestTemplate, 'id' | 'custom' | 'focus'>) => void;
  removeCustomQuest: (id: string) => void;
  setHardMode: (on: boolean) => void;
  buyItem: (id: ItemId) => void;
  useItem: (id: ItemId) => void;
  addReward: (title: string, cost: number) => void;
  removeReward: (id: string) => void;
  buyReward: (id: string) => void;
  toggleGuildQuest: (q: GuildQuest) => void;
  dismissEvent: () => void;
  importSave: (data: GameState) => void;
  wipe: () => void;
}

const pick = (s: GameState): GameState => ({
  player: s.player,
  activeQuestIds: s.activeQuestIds,
  customQuests: s.customQuests,
  today: s.today,
  history: s.history,
  log: s.log,
  rewards: s.rewards ?? [],
  plan: s.plan,
  nextPlan: s.nextPlan,
  excludedQuestIds: s.excludedQuestIds ?? [],
  records: s.records ?? {},
  customRecords: s.customRecords ?? [],
  gym: s.gym ?? { custom: [], logs: {} },
});

/** Events that get a full-screen System window. Others are shown inline. */
const POPUPS = new Set<SystemEvent['kind']>(['levelUp', 'rankUp', 'dailyClear', 'penalty', 'penaltyCleared', 'shieldUsed', 'itemUsed', 'gateCleared']);
const showable = (e: SystemEvent) => POPUPS.has(e.kind) && !(e.kind === 'itemUsed' && e.item === 'pass');

/** The player's current game day. */
const day = (g: GameState) => g.today?.date ?? E.dateKey(new Date(), g.player?.timezone);

// server calls run one at a time, in order
let queue: Promise<unknown> = Promise.resolve();

export const useGame = create<Store>()(
  persist(
    (set, get) => {
      const isRemote = () => ONLINE && !!get().ownerId;

      const show = (events: SystemEvent[]) => {
        if (!events.length) return;
        feedback(events);
        set({ events: [...get().events, ...events.filter(showable)] });
      };

      /** Send an action to the server; adopt its state. */
      const send = (action: string, args?: Record<string, unknown>, opts: { showServerEvents?: boolean } = {}) => {
        const owner = get().ownerId;
        queue = queue.then(async () => {
          set({ sync: 'saving' });
          try {
            const r = await callGame(action, args);
            if (get().ownerId !== owner) return; // signed out meanwhile
            set({ ...pick(r.state), sync: 'idle', syncError: null, loaded: true });
            if (opts.showServerEvents) show(r.events);
          } catch (e) {
            set({ sync: 'error', syncError: (e as Error).message });
            // our optimistic copy may be wrong now; get the truth
            try {
              const r = await callGame('load');
              if (get().ownerId === owner) set({ ...pick(r.state), loaded: true });
            } catch {
              /* offline; keep showing the cache */
            }
          }
        });
        return queue;
      };

      /** Apply locally right away, then (online) confirm with the server. */
      const act = (
        local: (g: GameState) => { state: GameState; events: SystemEvent[] },
        action: string,
        args?: Record<string, unknown>,
      ) => {
        const r = local(pick(get()));
        set(pick(r.state));
        show(r.events);
        if (isRemote()) void send(action, args);
      };
      const plain = (fn: (g: GameState) => GameState) => (g: GameState) => ({ state: fn(g), events: [] });

      return {
        ...E.EMPTY_STATE,
        events: [],
        ownerId: null,
        sync: 'idle',
        syncError: null,
        loaded: !ONLINE,

        setUser: async (uid) => {
          if (uid === get().ownerId && get().loaded) return;
          if (uid !== get().ownerId) set({ ...E.EMPTY_STATE, events: [], ownerId: uid, loaded: false });
          if (uid) await get().reload();
        },

        reload: async () => {
          if (!isRemote()) return;
          set({ sync: 'loading' });
          await send('load', undefined, { showServerEvents: true });
          set({ loaded: true });
        },

        awaken: (input) => {
          const full = { ...input, timezone: E.deviceTimezone() };
          set({ ...E.awaken(pick(get()), full), events: [] });
          if (isRemote()) void send('awaken', { ...full });
        },

        tick: () => {
          if (isRemote()) {
            // the server closes out days; only ask when the date has actually changed
            const t = get().today;
            if (t && t.date !== E.dateKey(new Date(), get().player?.timezone)) void send('tick', undefined, { showServerEvents: true });
            return;
          }
          const cur = pick(get());
          const r = E.tick(cur);
          if (r.state !== cur) set(pick(r.state));
          show(r.events);
        },

        toggleQuest: (id) => act((g) => E.toggleQuest(g, id), 'toggleQuest', { id }),
        clearPenalty: () => act((g) => E.clearPenalty(g), 'clearPenalty'),
        allocate: (s) => act(plain((g) => E.allocatePoint(g, s)), 'allocate', { stat: s }),
        setActiveQuests: (ids) => act(plain((g) => E.setActiveQuests(g, ids)), 'setActiveQuests', { ids }),
        setPlan: (slots, when) => act(plain((g) => E.setPlan(g, slots, when)), 'setPlan', { slots, when }),
        setFocus: (focus, when) => act(plain((g) => E.setFocus(g, focus, when)), 'setFocus', { focus, when }),
        logRecord: (id, value) => act(plain((g) => T.logRecord(g, id, value, day(g))), 'logRecord', { id, value }),
        removeRecordEntry: (id, index) => act(plain((g) => T.removeRecordEntry(g, id, index)), 'removeRecordEntry', { id, index }),
        addCustomRecord: (name, unit) => {
          const id = E.newId('rec');
          act(plain((g) => T.addCustomRecord(g, name, unit, id)), 'addCustomRecord', { name, unit, id });
        },
        logGym: (id, entry) => act(plain((g) => T.logGym(g, id, entry, day(g))), 'logGym', { id, ...entry }),
        removeGymEntry: (id, index) => act(plain((g) => T.removeGymEntry(g, id, index)), 'removeGymEntry', { id, index }),
        addGymExercise: (name, group) => {
          const id = E.newId('gym');
          act(plain((g) => T.addGymExercise(g, name, group, id)), 'addGymExercise', { name, group, id });
          return id;
        },
        toggleExcluded: (id) => act(plain((g) => E.toggleExcluded(g, id)), 'toggleExcluded', { id }),
        // the server looks the Gate up itself; the local copy is just for an instant result
        claimGate: (gate) => act((g) => E.claimGateReward(g, gate), 'claimGate', { id: gate.id }),
        addCustomQuest: (q) => {
          const id = E.newId('custom');
          act(plain((g) => E.addCustomQuest(g, q, id)), 'addCustomQuest', { ...q, id });
        },
        removeCustomQuest: (id) => act(plain((g) => E.removeCustomQuest(g, id)), 'removeCustomQuest', { id }),
        setHardMode: (on) =>
          act(plain((g) => (g.player ? { ...g, player: { ...g.player, hardMode: on } } : g)), 'setHardMode', { on }),
        buyItem: (id) => act((g) => E.buyItem(g, id), 'buyItem', { id }),
        useItem: (id) => act((g) => E.useItem(g, id), 'useItem', { id }),
        addReward: (title, cost) => {
          const id = E.newId('reward');
          act(plain((g) => E.addReward(g, title, cost, id)), 'addReward', { title, cost, id });
        },
        removeReward: (id) => act(plain((g) => E.removeReward(g, id)), 'removeReward', { id }),
        buyReward: (id) => act((g) => E.buyReward(g, id), 'buyReward', { id }),
        toggleGuildQuest: (q) => act((g) => E.toggleGuildQuest(g, q), 'toggleGuildQuest', { id: q.id }),
        dismissEvent: () => set({ events: get().events.slice(1) }),
        importSave: (data) => {
          if (isRemote()) return; // the server owns online saves
          set({ ...E.EMPTY_STATE, ...pick(data), events: [] });
        },
        wipe: () => act(plain(() => E.EMPTY_STATE), 'wipe'),
      };
    },
    {
      name: 'arise-save-v1',
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ ...pick(s as Store), ownerId: (s as Store).ownerId }),
    },
  ),
);
