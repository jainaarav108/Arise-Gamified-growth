# Arise: UI redesign plan for the Embarko challenge

Scope: **visual and interaction only.** `src/game/*`, `src/store.ts`, `supabase/*` stay as they are.
Everything below lives in `src/screens`, `src/components`, `index.css`, `tailwind.config.js` and new asset files.

---

## 0. What the challenge rewards (and what that means for us)

| Embarko scores | What we do about it |
|---|---|
| **How the app looks** | Full visual overhaul (sections 2-4) and a landing screen judges see first |
| **Original idea** | A look of our own, not a copy of the manhwa's blue "system window" (section 1) |
| **Works on phone** | Phone-first already. Add 44px tap targets, safe areas, a test on a real phone at 360/390 px |
| **Video: hook, story, shows Embarko** | Design 4 "camera moments" on purpose (section 5) |
| Post reach and bonus points | A shareable **Hunter License** card (section 3.4) |

**Hard facts:**
- **Registration closes 30 Nov 2026** (two days away). Resubmitting is allowed before then, and the latest entry is judged. Ship a first version early and keep improving it.
- The app has to be **deployed on Embarko** (`yourname.embarko.app`) through their deploy prompt. Say yes when it offers to keep the app, or it is deleted after 24 h. Supabase can stay as the backend.
- **Judges won't make an account.** Right now online mode forces Auth before anything shows. Add a **"Try it now" guest mode** that uses the existing local mode with a seeded demo hunter (around LV 14, C-rank, a 9-day streak, a full heatmap and a guild). It's a UI entry point, so the rules don't change.

---

## 1. Art direction: "The Gate"

The current look (Orbitron + Rajdhani, cyan glow, grid background, violet mana) is the default "sci-fi HUD", and it reads as a fan recreation. The new direction keeps the dark, game-like mood but gives Arise an identity of its own.

**Concept:** your day is a *Gate*. The app is the terminal that opens it. It should feel cold and precise while you're idle, then turn warm and loud when you earn something.

- **Obsidian ground:** near-black with a faint blue tint (`#07090D`). Panels are matte, not glassy. No more glow on every border.
- **One cold accent for the system:** ice cyan `#5CE1FF`. It's only for focus, progress and active state.
- **One warm accent for rewards:** ember gold `#FFB547`. XP, Gold, level-ups and rank-ups always arrive in gold, so the brain learns that gold means reward.
- **One danger colour:** crimson `#FF3D5A`, only for the Penalty Zone and the midnight countdown.
- **No violet anywhere** (taste-skill rule). Today `mana #7c5cff`, B-rank and PER all use violet:
  guild quests switch to **jade `#3DDC97`**, B-rank to **cobalt `#4D7CFF`**, and PER to **teal**.
- **Shape language:** cut corners (a 45° chamfer on one corner, made with `clip-path`) instead of rounded boxes with corner brackets. One radius scale and one card style everywhere.
- **Texture:** one subtle noise layer plus a single slow "gate" light behind the hero card. Drop the global grid and the scanlines.

### Type
| Role | Font | Why |
|---|---|---|
| Display / numbers | **Chakra Petch** 600-700 (Google Fonts) | Angular and game-like, with more character than Orbitron and easier to read on a phone |
| Body / UI | **Inter Tight** 400-600 | Clean and compact for quest text |
| Counters, timers, logs | **JetBrains Mono** (tabular) | Numbers stop jumping as they count |

### Rank palette (rank letter, emblem and frame)
E steel `#8A94A6` · D jade `#3DDC97` · C ice `#5CE1FF` · B cobalt `#4D7CFF` · A ember `#FFB547` · **S crimson with a moving shimmer** (the only animated rank)

### Icons
Replace the unicode glyphs (◆ ▣ ⚑ ◈ ⚙ ⚔ ➶ ✚ ✦ ◉ 🔥) with one custom SVG set. Use 24 px, a 1.75 stroke and the same corner cut as the cards. That covers 5 tabs, 5 stats and 4 items (Shield, Potion, Pass, Elixir), plus streak, gold and XP.

---

## 2. Design system (build this first, about 2 hours)

- `tokens.css`: colours, spacing (4-pt), radius, the chamfer size, shadows and motion durations as CSS variables. Tailwind reads them.
- Components: `Panel` (replaces `SystemWindow`), `Button` (primary/ghost/danger, one pair only), `Bar` (segmented XP bar with a gold "gain" ghost), `RankEmblem` (SVG hex emblem instead of a square), `StatIcon`, `Counter` (rolls numbers up), `Sheet` (bottom sheet for confirmations), `Toast`.
- **Motion rules** (from the taste skill, adapted to an app):
  - Every tappable thing presses: scale 0.97 plus a short haptic. Cards lift on hover on desktop.
  - Each screen enters once (a 180 ms stagger of 3 groups max). Nothing fades in on scroll.
  - Celebrations are the only big motion, and they're skippable.
  - `prefers-reduced-motion` turns everything into an instant swap.
- Tap targets at least 44 px, bottom content clear of the dock, and `safe-area` insets on all edges.

---

## 3. Screen by screen

### 3.1 Landing / boot (new, for logged-out visitors and judges)
This is the one place the taste skill's *gaming page* rules apply in full:
- A full-bleed **key art**: a vertical rift of light (a WebGL shader, the **one** effect, with a still-image fallback) with **ARISE** set huge across it.
- One launch line: *"Real-life daily quests. Miss one and you enter the Penalty Zone."*
- One hard fact under it, e.g. "5 stats · 6 ranks · resets at midnight".
- Two buttons only: **Try it now** (guest demo) and **Sign in**.
- A short boot sequence the first time (`SYSTEM ONLINE… PLAYER DETECTED`), 1.2 s and skippable.

### 3.2 Awakening (onboarding)
- Full-screen steps with one question each, a progress rail at the top, and big tap cards for focus areas.
- **Stat allocation on a pentagon radar:** drag the vertices or tap +/− and watch the shape grow. Same numbers, far more visual.
- Ends with a **"You have awakened" stinger**: an E-rank emblem forges in, then the name types out.

### 3.3 Quests (home, the most important screen)
- **Hunter card** at the top: the rank emblem with a circular XP ring around it, name, LV, Gold and the streak flame. One compact block in place of the current strip plus three boxes.
- **Midnight countdown as a "gate closing" ring** next to it. It stays ice cyan and turns crimson and pulses under 3 h if quests are left.
- Multiplier shown as a chip on the card (`×1.25 · 7-day streak`), with the next tier as a faint ghost chip.
- **Quest cards:** a stat-coloured edge, title, detail and an XP pill.
  - **Swipe right or hold to complete.** A fill sweeps across, haptic + sound, then **XP particles fly into the XP ring** and the counter rolls up.
  - Tapping again undoes it with a quiet reverse, the same as today.
- **Guild quests** sit in their own jade-edged group with the creator's avatar initial.
- **All cleared:** a full-screen "DAILY QUEST CLEARED" stinger (clear bonus rolling up, streak +1). The screen then calms into a "Come back tomorrow" state with the gate ring closed.

### 3.4 Status → "Hunter License"
- The top becomes a **license card**: emblem, name, title, rank, LV and a QR-style code pattern, with a holographic sheen that follows device tilt (on a phone) or the pointer.
  **Share button** → exports a PNG for Instagram stories (this drives post reach).
- **Stats as a pentagon radar** plus rows. Each row has its icon, value, a training bar toward the next +1, and a gold **+** when points are unspent. Spending a point grows the radar live.
- The **record heatmap** stays but uses the new palette, and tapping a day shows a tooltip.
- **System log** in mono, like a terminal feed with timestamps.

### 3.5 Guild
- **Podium for the top 3** (emblems at three heights), then ranked rows with weekly XP bars.
- Your own row stays pinned at the bottom if you're off-screen.
- The feed looks like a chat timeline ("Riya cleared the Daily Quest · +85 XP").
- Invite code in a big copyable "key" chip with a share sheet.

### 3.6 Shop
- Item cards with **rarity frames**: Potion = common steel, Shield = rare ice, Pass = epic cobalt, Elixir = legendary ember.
- Buying shows a coin-drop animation, then the item slides into the inventory row.
- Real-life rewards (custom) sit in their own "Black Market" list in the same card style.

### 3.7 System (Settings)
- A grouped list in the iOS style using the new tokens. Hard Mode is a crimson toggle with a confirm sheet.
- Music and sound switches, the quest editor as bottom sheets.

### 3.8 Navigation
- A **floating dock** with 5 custom icons, raised from the bottom edge.
- **Quests sits in the centre**, slightly larger.
- The active tab gets an ice underline that slides between tabs (keep the framer `layoutId`).
- A gold dot appears on Status when points are unspent.

### 3.9 Event popups (`EventPopup.tsx`)
One full-screen "System Notice" template with variants:
- **Level Up:** a gold flash, the number rolls from old to new, then "+3 stat points" and a **Spend now** button.
- **Rank Up:** a cinematic. Black screen, the new emblem forges in with rank colour light rays, and the rank name drops in. **This is the video hook.**
- **Penalty:** see below.
- **Daily clear, shield used, purchase, stat up:** smaller toasts from the top so they don't block.

### 3.10 Penalty Zone (the signature moment)
- The **whole app turns crimson**: a red vignette, a glitch transition, an alarm sound and a heavy haptic.
- Today's quests show as **sealed behind a chain/lock overlay**.
- The penalty quest becomes the only bright thing on screen, with a big **hold-to-confirm** button (hold 1.5 s).
- Clearing it **shatters the seal** and colour floods back into the app.

---

## 4. Game UI references to study (for patterns, not to copy)

| Reference | What to take from it |
|---|---|
| **Zenless Zone Zero** menus | Bold type, sticker-like cards, confident colour blocks |
| **Persona 5** | Angular motion and screen transitions with attitude (our penalty glitch) |
| **Destiny 2** director / inventory | Rarity colour logic, clean dark panels, the shop frames |
| **Honkai: Star Rail** | Calm, elegant panels and the level-up and character card layouts (the Hunter License) |
| **Valorant** | Restraint: one accent colour, sharp cut corners, a very readable HUD |
| **Duolingo** | Streak flame, league podium and the cleared-lesson celebration pacing |
| **Habitica / Habit Slayer** | How RPG stats map to habits, and what *not* to do (cluttered pixel UI) |

Browse: [Game UI Database](https://www.gameuidatabase.com) (filter by "Menu", "Level Up", "Leaderboard", "Shop"), Dribbble searches like "gamified habit tracker dark" and "RPG mobile UI", and the [itch.io game UI collections](https://itch.io/c/4641304/ui).

---

## 5. Built for the video (40 s to 3 min, vertical)

Plan the UI so these four moments look good on camera:
1. **Hook (0-3 s):** the Rank-Up cinematic or the Penalty Zone red takeover, straight away.
2. **The loop:** swipe a quest → XP flies → Level Up → spend a point → the radar grows.
3. **The threat:** the midnight ring goes red, then the Penalty Zone and breaking the seal.
4. **Social + Embarko:** the guild podium, sharing the Hunter License, then the `yourname.embarko.app` link on screen and the "Deployed with Embarko" story.

Add `?demo=rankup`, `?demo=penalty` and `?demo=levelup` URL triggers (UI-only, guest mode) so each moment can be recorded on cue without hacking the save.

---

## 6. Build order (fits the 2 days left)

**Day 1 (28 Nov)**
1. Tokens, fonts, icon set, the `Panel/Button/Bar/RankEmblem/Counter` components.
2. Guest demo mode + landing screen. Deploy to Embarko early (a first entry is a safety net).
3. The Quests screen redesign + swipe to complete + XP particles + the new nav dock.

**Day 2 (29 Nov)**
4. Event popups (Level Up, Rank Up), the Penalty Zone takeover, the Daily Clear stinger.
5. Status → Hunter License + radar + share PNG. Then a quick pass over Guild, Shop and System.
6. Test on a real phone (Android Chrome + iPhone Safari PWA), check reduced motion and tap sizes, then redeploy.
7. Record the video and post it with #DeployWithEmbarko, then submit both links **before 30 Nov**.

**Cut line if time runs out:** skip the landing shader (use a still) and the Shop/Guild polish. Never skip guest mode, the Quests screen or the Level Up / Penalty moments.
