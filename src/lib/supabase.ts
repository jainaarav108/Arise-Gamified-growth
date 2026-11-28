import { createClient, FunctionsHttpError } from '@supabase/supabase-js';
import type { GameState, SystemEvent } from '../game/types';

import { SUPABASE_ANON_KEY, SUPABASE_URL } from '../config';

const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined) || SUPABASE_URL;
const key = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) || SUPABASE_ANON_KEY;

/** null when the app runs without a backend (local-only mode). */
export const supabase = url && key ? createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true } }) : null;
export const ONLINE = !!supabase;

export interface GameResponse {
  state: GameState;
  events: SystemEvent[];
}

export async function callGame(action: string, args?: Record<string, unknown>): Promise<GameResponse> {
  if (!supabase) throw new Error('Offline mode');
  const { data, error } = await supabase.functions.invoke('game', { body: { action, args } });
  if (error) {
    let msg = error.message;
    if (error instanceof FunctionsHttpError) {
      try {
        msg = (await error.context.json()).error ?? msg;
      } catch {
        /* keep default */
      }
    }
    throw new Error(msg);
  }
  return data as GameResponse;
}

export interface ProfileRow {
  id: string;
  name: string;
  level: number;
  rank: string;
  total_xp: number;
  week_xp: number;
  week_start: string;
  streak: number;
  best_streak: number;
  days_cleared: number;
  quests_completed: number;
  today_done: number;
  today_total: number;
  today_date: string | null;
  hard_mode: boolean;
  guild_quests_done?: number;
}

export interface GuildRow {
  id: string;
  name: string;
  invite_code: string;
  owner_id: string;
}

export interface ActivityRow {
  id: number;
  player_id: string;
  name: string;
  kind: string;
  payload: Record<string, unknown>;
  created_at: string;
}
