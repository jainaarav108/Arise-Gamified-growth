import { useCallback, useEffect, useState } from 'react';
import type { Stat, Tier } from '../game/types';
import { useGame } from '../store';
import { supabase } from './supabase';

export interface GuildQuestRow {
  id: string;
  guild_id: string;
  title: string;
  detail: string;
  stat: Stat;
  tier: Tier;
  created_by: string;
  creator_name: string;
  created_at: string;
}

/** The current player's guild id and its active guild quests, kept live. */
export function useGuildQuests() {
  const me = useGame((s) => s.ownerId);
  const [guildId, setGuildId] = useState<string | null | undefined>(undefined);
  const [quests, setQuests] = useState<GuildQuestRow[]>([]);

  const load = useCallback(async () => {
    if (!supabase || !me) {
      setGuildId(null);
      return;
    }
    const { data: m } = await supabase.from('guild_members').select('guild_id').eq('player_id', me).maybeSingle();
    setGuildId(m?.guild_id ?? null);
    if (!m) {
      setQuests([]);
      return;
    }
    const { data } = await supabase.from('guild_quests').select('*').eq('guild_id', m.guild_id).eq('active', true).order('created_at');
    setQuests((data as GuildQuestRow[]) ?? []);
  }, [me]);

  useEffect(() => {
    void load();
    if (!supabase) return;
    const ch = supabase
      .channel(`guild-quests-${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'guild_quests' }, () => void load())
      .subscribe();
    return () => void supabase!.removeChannel(ch);
  }, [load]);

  return { guildId, quests, reload: load };
}
