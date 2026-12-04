# Arise

Level up in real life. Daily quests, streaks, ranks, penalties, gates and raids. It's an installable web app (PWA), so it runs on iPhone and Android from one codebase.

**Live:** https://arise-rust.vercel.app (try the demo, no account needed)

## Deploying

- **App:** hosted on Vercel. Every push to `main` deploys (or run `vercel deploy --prod`).
- **Reminders:** web push from the `notify` function, every 15 minutes (`supabase/cron.notify.template.sql`). Keys live in Supabase secrets: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `NOTIFY_SECRET`.
- **Server functions** (after changing `src/game` or `supabase/functions`):
  `npm run functions:sync && npx supabase functions deploy game tick-all notify --remote=pofmyqosrqdpnphbeqju --use-api`
- **Database changes:** add a new file in `supabase/migrations/` and run it in the Supabase SQL Editor.

## Run it

```bash
npm install
npm run dev      # http://localhost:5173 (also shown on your Wi-Fi IP for testing on your phone)
npm test         # game engine tests
npm run build    # production build into dist/
```

## How the game works (Milestone 1)

- **Daily Quests** reset at midnight (device time). Each quest gives XP, Gold and trains its stat.
- **Clear every quest** → clear bonus (+30 XP + 5 per quest, +25 Gold) and **+1 streak**.
- **Streak multiplier** on quest XP: 3 days ×1.1 · 7 days ×1.25 · 14 days ×1.5 · 30 days ×2.
- **Fail a day (or skip opening the app)** → streak resets, you enter the **Penalty Zone**: the next day's quests are sealed until you clear a penalty quest. **Hard Mode** also takes 25% of a level's XP per missed day (max 3).
- **Levels**: level N → N+1 needs `50 + 25·N` XP. Each level gives 3 stat points.
- **Ranks**: E (1) · D (10) · C (20) · B (35) · A (50) · S (70). Milestone 4 adds Rank-Up Trials.
- **Stats**: STR, AGI, VIT, INT, PER. Value = base (from Awakening) + points spent + 1 per 100 quest XP in that stat.

## Project layout

```
src/game/engine.ts     all game rules (pure functions) + tests in engine.test.ts
src/game/quests.ts     quest library, penalty quests, Awakening suggestions
src/store.ts           app state: instant local update, then confirmed by the server
src/lib/supabase.ts    Supabase client + `game` function caller (local mode if no keys)
supabase/functions/    `game` (every player action) and `tick-all` (hourly reset); they run src/game via `npm run functions:sync`
src/fx.ts              synthesized sounds + vibration (Android)
src/screens/           Awakening, Quests, Status, Guild, Settings
src/sw.ts              service worker (offline; push notifications in Milestone 2)
supabase/migrations/   database schema for Milestone 2 (not applied yet)
scripts/make-icons.mjs regenerates the PNG app icons
```

## Roadmap

1. ✅ **Core**: Awakening, daily quests, XP/levels/stats, streak multiplier, penalties, Status
2. ✅ **Guild** (code done, see SETUP.md to go live): accounts, server-checked saves, invite codes, live leaderboard, guild feed, hourly midnight reset
   - 2b. Push notifications (morning quests / evening warning)
3. **Steps**: iPhone Shortcuts sync, Android app (Capacitor + Health Connect)
4. **Progression**: Gates, Rank-Up Trials, Emergency Quests, Gold shop, loot, titles
5. **Endgame**: Boss Raids, Shadow mastery (ARISE), focus timer, journal
