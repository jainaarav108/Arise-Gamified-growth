import type { Focus, QuestTemplate, Stat, Tier } from './types.ts';

export const TIER_REWARD: Record<Tier, { xp: number; gold: number }> = {
  easy: { xp: 20, gold: 10 },
  normal: { xp: 35, gold: 20 },
  hard: { xp: 60, gold: 35 },
};

const q = (id: string, title: string, detail: string, stat: Stat, tier: Tier, focus: Focus[]): QuestTemplate => ({
  id,
  title,
  detail,
  stat,
  tier,
  focus,
});

/** The starting quest library. Players pick from these at Awakening and can add their own. */
export const QUEST_LIBRARY: QuestTemplate[] = [
  // STR
  q('pushups', '50 Push-ups', 'Split into sets if needed.', 'STR', 'normal', ['body']),
  q('squats', '50 Squats', 'Full depth, controlled.', 'STR', 'normal', ['body']),
  q('situps', '50 Sit-ups', 'Or a 2-minute plank.', 'STR', 'easy', ['body']),
  q('workout', 'Complete a Workout', '30+ minutes of strength training.', 'STR', 'hard', ['body']),
  q('lunges', '40 Lunges', '20 per leg.', 'STR', 'normal', ['body']),
  q('pullups', '20 Pull-ups or Rows', 'Use a bar, a table edge or a band.', 'STR', 'hard', ['body']),
  q('plank', '3-minute Plank', 'In total, in as many sets as you need.', 'STR', 'easy', ['body']),
  // AGI
  q('steps', 'Walk 8,000 Steps', 'Steps sync arrives in Milestone 3. Tick it yourself for now.', 'AGI', 'normal', ['body', 'health']),
  q('run', 'Run 3 km', 'Any pace. Treadmill counts.', 'AGI', 'hard', ['body']),
  q('stretch', 'Stretch 10 Minutes', 'Mobility or yoga.', 'AGI', 'easy', ['body', 'health']),
  q('jumprope', 'Jump Rope 5 Minutes', 'Or jumping jacks.', 'AGI', 'normal', ['body']),
  q('stairs', 'Climb 10 Flights of Stairs', 'Through the day is fine.', 'AGI', 'easy', ['body', 'health']),
  q('sprints', '6 Sprints', '20 seconds hard, walk back to rest.', 'AGI', 'hard', ['body']),
  q('cycle', 'Cycle 5 km', 'Outdoor or stationary.', 'AGI', 'normal', ['body', 'health']),
  // VIT
  q('water', 'Drink 2.5 L of Water', 'Track it through the day.', 'VIT', 'easy', ['health']),
  q('sleep', 'Sleep Before 11:30 PM', 'Lights out, phone down.', 'VIT', 'normal', ['health', 'discipline']),
  q('nojunk', 'No Junk Food', 'No sugar drinks, chips or fast food today.', 'VIT', 'normal', ['health', 'discipline']),
  q('cleaneat', 'Eat a Home-cooked Meal', 'Real food, made by you or your family.', 'VIT', 'easy', ['health']),
  q('veggies', 'Eat 3 Servings of Vegetables', 'Across the day.', 'VIT', 'normal', ['health']),
  q('sunlight', '15 Minutes of Sunlight', 'Outside, ideally in the morning.', 'VIT', 'easy', ['health']),
  q('nosugar', 'No Added Sugar', 'No sweets, soft drinks or desserts today.', 'VIT', 'hard', ['health', 'discipline']),
  // INT
  q('read', 'Read 20 Pages', 'Books, not feeds.', 'INT', 'normal', ['mind']),
  q('study', 'Study / Skill Practice 1 Hour', 'Deep work on a skill you are building.', 'INT', 'hard', ['mind', 'focus']),
  q('learn', 'Learn Something New (15 min)', 'Course, lecture, language practice.', 'INT', 'easy', ['mind']),
  q('write', 'Write 300 Words', 'Notes, a story, a blog post, anything.', 'INT', 'normal', ['mind', 'focus']),
  q('puzzle', 'Solve a Puzzle', 'Chess, sudoku or a logic puzzle.', 'INT', 'easy', ['mind']),
  q('summary', 'Summarize What You Learned', 'Five lines on one idea from today.', 'INT', 'easy', ['mind', 'discipline']),
  q('language', 'Language Practice 20 Minutes', 'Vocabulary, a lesson or a conversation.', 'INT', 'normal', ['mind']),
  // PER
  q('meditate', 'Meditate 10 Minutes', 'Sit still, breathe, observe.', 'PER', 'easy', ['mind', 'focus']),
  q('journal', 'Write a Journal Entry', 'What went well, what to fix.', 'PER', 'easy', ['mind', 'discipline']),
  q('nophone', 'No Phone First Hour Awake', 'Own your morning.', 'PER', 'normal', ['discipline', 'focus']),
  q('screentime', 'Screen Time Under 3 Hours', 'Social and entertainment apps.', 'PER', 'hard', ['discipline', 'focus']),
  q('coldshower', 'Take a Cold Shower', 'At least 1 minute cold.', 'PER', 'normal', ['discipline']),
  q('wakeup', 'Wake Up Before 7 AM', 'No snooze.', 'PER', 'normal', ['discipline']),
];

/** Penalty quests: assigned the day after a failed Daily Quest. Must be cleared first. */
export const PENALTY_QUESTS = [
  { title: 'PENALTY: 100 Burpees', detail: 'Survive the Penalty Zone. Other quests are sealed until you clear it.' },
  { title: 'PENALTY: 5 km Walk', detail: 'Survive the Penalty Zone. Other quests are sealed until you clear it.' },
  { title: 'PENALTY: 150 Squats', detail: 'Survive the Penalty Zone. Other quests are sealed until you clear it.' },
  { title: 'PENALTY: 3-minute Plank (total)', detail: 'Survive the Penalty Zone. Other quests are sealed until you clear it.' },
];

export const FOCUS_INFO: Record<Focus, { label: string; stat: Stat; blurb: string }> = {
  body: { label: 'Body', stat: 'STR', blurb: 'Strength, fitness, physique' },
  health: { label: 'Health', stat: 'VIT', blurb: 'Sleep, water, food' },
  mind: { label: 'Mind', stat: 'INT', blurb: 'Reading, learning, skills' },
  focus: { label: 'Focus', stat: 'PER', blurb: 'Deep work, less screen time' },
  discipline: { label: 'Discipline', stat: 'PER', blurb: 'Mornings, habits, willpower' },
};

export function suggestQuests(focus: Focus[], minutes: number): string[] {
  const max = minutes <= 15 ? 3 : minutes <= 30 ? 4 : minutes <= 60 ? 5 : 6;
  const picked: string[] = [];
  // round-robin across chosen focus areas so the plan is balanced
  const pools = focus.map((f) => QUEST_LIBRARY.filter((t) => t.focus[0] === f || t.focus.includes(f)));
  let i = 0;
  while (picked.length < max && pools.some((p) => p.length)) {
    const pool = pools[i % pools.length];
    const next = pool.shift();
    if (next && !picked.includes(next.id)) {
      if (!(minutes <= 30 && next.tier === 'hard')) picked.push(next.id);
    }
    i++;
  }
  return picked;
}

/** Guild Gate quests. Targets are per active member; everyone adds what they did with + and −. */
export interface GateQuestTemplate {
  id: string;
  title: string;
  unit: string;
  /** target per active guild member */
  perMember: number;
  /** how much one tap on + adds */
  step: number;
  stat: Stat;
}

export const GATE_QUESTS: GateQuestTemplate[] = [
  { id: 'g-walk', title: 'Walk {n} km', unit: 'km', perMember: 5, step: 1, stat: 'AGI' },
  { id: 'g-run', title: 'Run {n} km', unit: 'km', perMember: 3, step: 1, stat: 'AGI' },
  { id: 'g-pushups', title: '{n} Push-ups', unit: 'reps', perMember: 50, step: 10, stat: 'STR' },
  { id: 'g-squats', title: '{n} Squats', unit: 'reps', perMember: 60, step: 10, stat: 'STR' },
  { id: 'g-plank', title: '{n} Minutes of Plank', unit: 'min', perMember: 4, step: 1, stat: 'STR' },
  { id: 'g-water', title: 'Drink {n} L of Water', unit: 'L', perMember: 3, step: 1, stat: 'VIT' },
  { id: 'g-sleep', title: 'Sleep {n} Hours (8 h nights)', unit: 'h', perMember: 8, step: 1, stat: 'VIT' },
  { id: 'g-read', title: 'Read {n} Pages', unit: 'pages', perMember: 30, step: 5, stat: 'INT' },
  { id: 'g-study', title: 'Study {n} Minutes', unit: 'min', perMember: 60, step: 10, stat: 'INT' },
  { id: 'g-meditate', title: 'Meditate {n} Minutes', unit: 'min', perMember: 15, step: 5, stat: 'PER' },
  { id: 'g-offline', title: '{n} Phone-free Hours', unit: 'h', perMember: 3, step: 1, stat: 'PER' },
];
