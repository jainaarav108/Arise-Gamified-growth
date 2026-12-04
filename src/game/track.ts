/**
 * Track: personal records (your max push-ups, pull-ups, …) and a gym log (weight × reps × sets
 * per exercise, with full history). Pure functions on the game state, shared with the server.
 */
import type { GameState, GymEntry, GymExercise, RecordDef, RecordEntry } from './types.ts';

export const RECORDS: RecordDef[] = [
  { id: 'pushups', name: 'Push-ups', unit: 'reps' },
  { id: 'pullups', name: 'Pull-ups', unit: 'reps' },
  { id: 'squats', name: 'Squats', unit: 'reps' },
  { id: 'situps', name: 'Sit-ups', unit: 'reps' },
  { id: 'dips', name: 'Dips', unit: 'reps' },
  { id: 'plank', name: 'Plank', unit: 'sec' },
  { id: 'run', name: 'Longest run', unit: 'km' },
];

export const GYM_EXERCISES: GymExercise[] = [
  { id: 'bench', name: 'Bench Press', group: 'Chest' },
  { id: 'incline', name: 'Incline Bench Press', group: 'Chest' },
  { id: 'chestpress', name: 'Chest Press Machine', group: 'Chest' },
  { id: 'fly', name: 'Dumbbell Fly', group: 'Chest' },
  { id: 'deadlift', name: 'Deadlift', group: 'Back' },
  { id: 'row', name: 'Barbell Row', group: 'Back' },
  { id: 'latpull', name: 'Lat Pulldown', group: 'Back' },
  { id: 'seatedrow', name: 'Seated Cable Row', group: 'Back' },
  { id: 'squat', name: 'Squat', group: 'Legs' },
  { id: 'legpress', name: 'Leg Press', group: 'Legs' },
  { id: 'rdl', name: 'Romanian Deadlift', group: 'Legs' },
  { id: 'legcurl', name: 'Leg Curl', group: 'Legs' },
  { id: 'legext', name: 'Leg Extension', group: 'Legs' },
  { id: 'calf', name: 'Calf Raise', group: 'Legs' },
  { id: 'hipthrust', name: 'Hip Thrust', group: 'Legs' },
  { id: 'ohp', name: 'Overhead Press', group: 'Shoulders' },
  { id: 'lateral', name: 'Lateral Raise', group: 'Shoulders' },
  { id: 'curl', name: 'Bicep Curl', group: 'Arms' },
  { id: 'hammer', name: 'Hammer Curl', group: 'Arms' },
  { id: 'pushdown', name: 'Tricep Pushdown', group: 'Arms' },
  { id: 'skull', name: 'Skull Crusher', group: 'Arms' },
];

const MAX_HISTORY = 400;

/** All gym exercises: the built-in list plus the player's own. */
export function gymExercises(state: GameState): GymExercise[] {
  return [...GYM_EXERCISES, ...(state.gym?.custom ?? [])];
}

/** All tracked records: the built-in list plus the player's own. */
export function recordDefs(state: GameState): RecordDef[] {
  return [...RECORDS, ...(state.customRecords ?? [])];
}

/** The best value ever logged for a record. */
export function bestRecord(state: GameState, id: string): RecordEntry | null {
  const h = state.records?.[id] ?? [];
  return h.reduce<RecordEntry | null>((best, e) => (!best || e.value > best.value ? e : best), null);
}

/** Log a new max for a record. Returns the state unchanged if the value is not a positive number. */
export function logRecord(state: GameState, id: string, value: number, date: string): GameState {
  if (!recordDefs(state).some((r) => r.id === id)) return state;
  const v = Math.round(Number(value) * 100) / 100;
  if (!Number.isFinite(v) || v <= 0 || v > 100_000) return state;
  const h = [...(state.records?.[id] ?? []), { value: v, date }].slice(-MAX_HISTORY);
  return { ...state, records: { ...(state.records ?? {}), [id]: h } };
}

/** Add your own record to track (for example "Burpees in 1 minute"). */
export function addCustomRecord(state: GameState, name: string, unit: string, id: string): GameState {
  const n = name.trim().slice(0, 40);
  const u = unit.trim().slice(0, 10) || 'reps';
  if (!n || recordDefs(state).some((r) => r.id === id || r.name.toLowerCase() === n.toLowerCase())) return state;
  return { ...state, customRecords: [...(state.customRecords ?? []), { id, name: n, unit: u, custom: true }].slice(0, 40) };
}

/** Add your own gym exercise. */
export function addGymExercise(state: GameState, name: string, group: string, id: string): GameState {
  const n = name.trim().slice(0, 40);
  if (!n || gymExercises(state).some((x) => x.id === id || x.name.toLowerCase() === n.toLowerCase())) return state;
  const gym = state.gym ?? { custom: [], logs: {} };
  return { ...state, gym: { ...gym, custom: [...gym.custom, { id, name: n, group: group.trim().slice(0, 20) || 'Other', custom: true }].slice(0, 60) } };
}

/** Log a session for an exercise: weight (kg, 0 for bodyweight), reps and sets. */
export function logGym(state: GameState, exerciseId: string, entry: Omit<GymEntry, 'date'>, date: string): GameState {
  if (!gymExercises(state).some((x) => x.id === exerciseId)) return state;
  const weight = Math.round(Number(entry.weight) * 4) / 4;
  const reps = Math.round(Number(entry.reps));
  const sets = Math.round(Number(entry.sets));
  if (![weight, reps, sets].every(Number.isFinite) || weight < 0 || weight > 1000 || reps < 1 || reps > 200 || sets < 1 || sets > 30) return state;
  const gym = state.gym ?? { custom: [], logs: {} };
  const h = [...(gym.logs[exerciseId] ?? []), { date, weight, reps, sets }].slice(-MAX_HISTORY);
  return { ...state, gym: { ...gym, logs: { ...gym.logs, [exerciseId]: h } } };
}

/** Remove one logged entry (a mistake). */
export function removeGymEntry(state: GameState, exerciseId: string, index: number): GameState {
  const h = state.gym?.logs[exerciseId];
  if (!h || index < 0 || index >= h.length) return state;
  return { ...state, gym: { ...state.gym!, logs: { ...state.gym!.logs, [exerciseId]: h.filter((_, i) => i !== index) } } };
}

/** Remove one logged record value (a mistake). */
export function removeRecordEntry(state: GameState, id: string, index: number): GameState {
  const h = state.records?.[id];
  if (!h || index < 0 || index >= h.length) return state;
  return { ...state, records: { ...state.records, [id]: h.filter((_, i) => i !== index) } };
}

/** One point per day for a chart: that day's heaviest weight. */
export function gymSeries(entries: GymEntry[]): { date: string; value: number }[] {
  const byDay = new Map<string, number>();
  for (const e of entries) byDay.set(e.date, Math.max(byDay.get(e.date) ?? 0, e.weight));
  return [...byDay.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([date, value]) => ({ date, value }));
}
