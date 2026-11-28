// `tick-all`: runs every hour (pg_cron). Closes out finished days for every player,
// so streaks break and penalties land even if someone stops opening the app.
import { createClient } from 'npm:@supabase/supabase-js@2';
import * as E from '../_shared/game/engine.ts';
import type { GameState } from '../_shared/game/types.ts';
import { Conflict, saveState } from '../_shared/persist.ts';

Deno.serve(async (req) => {
  const secret = Deno.env.get('CRON_SECRET');
  if (!secret || req.headers.get('x-cron-secret') !== secret) return new Response('forbidden', { status: 403 });

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });
  const { data, error } = await admin.from('player_state').select('player_id, state, version');
  if (error) return new Response(error.message, { status: 500 });

  let ticked = 0;
  for (const row of data as { player_id: string; state: GameState; version: number }[]) {
    if (!row.state.player) continue;
    const r = E.tick(row.state);
    if (r.state === row.state) continue;
    try {
      await saveState(admin, row.player_id, { state: row.state, version: row.version }, r.state, r.events);
      ticked++;
    } catch (e) {
      if (!(e instanceof Conflict)) console.error(row.player_id, e); // conflict = player was active; their own request ticked them
    }
  }
  return new Response(JSON.stringify({ players: data.length, ticked }), { headers: { 'Content-Type': 'application/json' } });
});
