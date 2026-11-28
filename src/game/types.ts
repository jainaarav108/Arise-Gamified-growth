export type Stat = 'STR' | 'AGI' | 'VIT' | 'INT' | 'PER';
export const STATS: Stat[] = ['STR', 'AGI', 'VIT', 'INT', 'PER'];

export type Rank = 'E' | 'D' | 'C' | 'B' | 'A' | 'S';
export type Tier = 'easy' | 'normal' | 'hard';

export interface QuestTemplate {
  id: string;
  title: string;
  detail: string;
  stat: Stat;
  tier: Tier;
  focus: Focus[];
  custom?: boolean;
}

export type Focus = 'body' | 'mind' | 'health' | 'discipline' | 'focus';

export interface DailyQuest {
  templateId: string;
  title: string;
  detail: string;
  stat: Stat;
  xp: number;
  gold: number;
  done: boolean;
}

export interface DayRecord {
  done: number;
  total: number;
  cleared: boolean;
  penalty: boolean;
}

export interface XpEvent {
  ts: number;
  xp: number;
  gold: number;
  reason: string;
}

export interface Player {
  name: string;
  createdAt: number;
  hardMode: boolean;
  /** IANA timezone, e.g. "Asia/Kolkata". Midnight reset happens in this zone. */
  timezone?: string;
  /** Stats chosen at Awakening (base values). */
  baseStats: Record<Stat, number>;
  /** Points the player spent manually from level-ups. */
  allocated: Record<Stat, number>;
  /** XP earned per stat through quests (every 100 = +1 stat). */
  statXp: Record<Stat, number>;
  totalXp: number;
  gold: number;
  streak: number;
  bestStreak: number;
  questsCompleted: number;
  daysCleared: number;
  penaltiesTaken: number;
  /** Extra stat points from Stat Elixirs. */
  bonusPoints?: number;
  inventory?: Partial<Record<ItemId, number>>;
  guildQuestsDone?: number;
  goldSpent?: number;
}

export type ItemId = 'shield' | 'potion' | 'pass' | 'elixir';

/** A real-life reward the player buys with Gold (e.g. "1 hour of gaming"). */
export interface Reward {
  id: string;
  title: string;
  cost: number;
  bought: number;
}

/** A quest created by a guild member; every member can do it once per day. */
export interface GuildQuest {
  id: string;
  title: string;
  detail: string;
  stat: Stat;
  tier: Tier;
}

export interface Today {
  date: string; // YYYY-MM-DD (device local)
  quests: DailyQuest[];
  penalty: DailyQuest | null; // must be cleared before the rest unlock
  clearedBonusGiven: boolean;
  /** XP actually given per quest today (after streak multiplier), so undo is exact. */
  awarded: Record<string, number>;
  bonus: { xp: number; gold: number } | null;
  /** XP Potion active today: quest XP multiplier. */
  boost?: number;
  /** Guild quests finished today: quest id → { xp, gold } awarded. */
  guildDone?: Record<string, { xp: number; gold: number; title: string }>;
}

export interface GameState {
  player: Player | null;
  activeQuestIds: string[];
  customQuests: QuestTemplate[];
  today: Today | null;
  history: Record<string, DayRecord>;
  log: XpEvent[];
  rewards?: Reward[];
}

/** Things the UI should celebrate after an action. */
export type SystemEvent =
  | { kind: 'levelUp'; level: number; points: number }
  | { kind: 'rankUp'; rank: Rank }
  | { kind: 'levelDown'; level: number }
  | { kind: 'dailyClear'; xp: number; gold: number; streak: number }
  | { kind: 'penalty'; missedDays: number; xpLost: number; brokenStreak: number }
  | { kind: 'penaltyCleared' }
  | { kind: 'statUp'; stat: Stat; value: number }
  | { kind: 'shieldUsed'; streak: number }
  | { kind: 'itemUsed'; item: ItemId }
  | { kind: 'purchase'; title: string; cost: number }
  | { kind: 'guildQuest'; title: string; xp: number };
