# Putting Arise online

## 1. Supabase (database + login + server)

1. Sign up at **supabase.com** (free).
2. **New project** → name `arise`, choose the **region closest to you**, set a database password and save it somewhere safe. Plan: **Free**.
3. When it's ready: **Authentication → Sign In / Providers → Email** → turn **off "Confirm email"** → Save.
   (Otherwise every sign-up needs an email link, and Supabase's free email sender only sends a few per hour.)
4. **Project Settings → API**: copy the **Project URL** and the **anon public** key into `src/config.ts` (or `.env.local` for local development).
   ⚠ Never put the **service_role** key or your database password in the app.
5. **SQL Editor → New query**: paste all of `supabase/migrations/0001_init.sql` → **Run**.
6. In a terminal in this folder, log in to the Supabase CLI so you can deploy the server functions:
   ```
   npx supabase login
   ```

## 2. Hosting

The app is live on Embarko at **https://arise.embarko.app**. Send the project source (without `node_modules`, `dist`, `.git`, `.env*` and `video/out`); Embarko builds it and serves it. `embarko.json` keeps the app id so every deploy updates the same app.

## 3. Then

- deploy the `game` and `tick-all` functions,
- set the hourly midnight-reset job (`supabase/cron.template.sql`),
- deploy the app,
- test sign-up → Awakening → quest → leaderboard on the live link.

## 4. Invite your friends

Open the link → (iPhone: Safari → Share → Add to Home Screen · Android: Chrome → ⋮ → Install app) →
create an account → Awakening → **Guild** tab → **Found a Guild** → **Invite** to share the code.
