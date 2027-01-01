# 2D Ragdoll Playground

2D Ragdoll Playground is a free, portrait, slapstick physics arcade game for phones: grab the wobbly ragdoll, whip it across the arena and let go, then rain chaos on it with anvils, TNT, bowling balls, angry geese, a T-Rex and 94 more objects to earn coins, chain combos and score knockouts.

![gameplay screenshot — KNOCKOUT in The Warehouse](screenshots/gameplay-knockout.png)
![screenshot — TNT explosion in Rooftop Rush](screenshots/gameplay-tnt-rooftop.png)
![gameplay screenshot — Mega Fling on Frozen Peak](screenshots/gameplay-mega-frozen.png)
![screenshot — the 100-object Collection](screenshots/gameplay-collection.png)

**Fling it. Smash it. Collect all 100!** Spend your loot on upgrades, arenas, 12 original "Blocky Legend" dummies and a 100-object collection.

- **Play in the browser:** [**Play 2D Ragdoll Playground in your browser**](https://f.ondev.store/barroonn/2d-ragdoll-playground/blob/eee77b6325d3e1ae97966a5a70b5c07f25d70f0f/)
- **No ads. No in-app purchases. No accounts. No trackers.** Fully playable
  offline after the first load — on a phone, use "Add to Home Screen" to install it.
- Built as a zero-dependency PWA: vanilla ES modules + Canvas 2D, DOM overlays,
  Web Audio synthesized sound effects. No bundler, no framework.
- All icons, fonts and audio ship locally; nothing is fetched from third
  parties at runtime.

---

## Quick start

Requires Node.js 18+ (tested on Node 22).

```bash
npm start            # serves on http://localhost:8080 and prints LAN URLs
PORT=9000 npm start  # custom port
```

- **Same computer:** open `http://localhost:8080/`.
- **Phone on the same Wi-Fi:** the server prints URLs like
  `http://192.168.x.x:8080/` — open one on your phone. (It binds `0.0.0.0`.)
- **Desktop browser:** the game is centred in a phone-width column (max 520 px).
- **Install as an app (PWA):** Android Chrome → ⋮ → *Add to Home screen* /
  *Install app*; iOS Safari → Share → *Add to Home Screen*. For a real install
  on a phone the game must be served over **HTTPS** (any static host works),
  because service workers require a secure context (`localhost` is the
  exception).

There is no build step. `npm run sync` (optional) re-copies the Twemoji icons
from the `@twemoji/svg` package into `assets/emoji/` and regenerates
`src/emoji-list.js`; only needed if you change icon mappings.

---

## How to play

| Action | How |
|---|---|
| Fling the dummy | Drag the dummy on the canvas and release quickly, or whip it sideways/downward. Faster flick = harder throw. |
| Smash with objects | Pick slot **1 / 2 / 3** (bottom-left), then tap the big **SMASH!** button. Objects fly in from off-screen, drop from the sky or charge in depending on their kind. |
| Mega Fling | **MEGA FLING** button — launches the dummy sky-high on a cooldown. |
| Fresh Dummy | **FRESH DUMMY** button — resets the arena, the dummy and its health at any time (also ends a KO celebration once the bonus has been paid). |
| Earn coins | Every hit pays coins. Crits pay more, combos multiply, and each knock-out pays a bonus based on level, combo, coin multiplier and arena bonus. |
| Progress | Spend coins in **Upgrades** and **Arenas**, unlock dummies in **Dummies**, buy/collect objects in **Objects** (grid, rarity/category filters, detail sheet, slot picker) and open the **Mystery Crate**. |
| Daily | Three daily missions + a login-streak bonus (Day 1…7) reset at local midnight. |
| Milestones | Claim coin + XP rewards at 10 / 25 / 50 / 75 / 100 owned objects. |

Progress is saved automatically in `localStorage` under
`2d-ragdoll-playground-save-v1` (sound/haptics toggles, missions, the lot). **Settings
→ Reset Progress** wipes it.

### Content at a glance

| | |
|---|---|
| Objects | **100** in 10 categories of 10 — Sports, Household, Heavy Metal, Boom!, Rides, Beasts, Nature, Space & Tech, Playground, Legends |
| Rarities | Common, Rare, Epic, Legendary, Mythic (with level gates and coin prices; a few are free/starter) |
| Behaviours | Projectiles, drops, vehicles, explosives, hazards, creatures — each object has its own parameters |
| Dummies | **12** original Blocky Legends (Rusty → Void Phantom, mythic at level 20) |
| Arenas | **6** — The Warehouse, Rooftop Rush (wind), Frozen Peak (ice/bounce), Lava Lab, Orbit Station, Toy Factory — each with a coin bonus and physics twist |
| Upgrades | **6** tracks — Fling Power, Ouch Factor, Coin Magnet, Combo Clock, Lucky Bonk, Quick Hands |
| Level titles | **30**, from *Ragdoll Rookie* to *Ragdoll Playground Legend* (`xpNeeded(level) = round(70·level^1.25 + 30)`) |
| Daily missions | 3 per day from 6 types, with coin + XP rewards |
| Milestones | 5 (10 / 25 / 50 / 75 / 100 objects) paying up to 60 000 coins |
| Mystery Crate | 750 coins; always yields a new (non-starter) object with rarity-weighted odds |

The game starts with 500 coins, three starter objects (Bowling Ball, Anvil,
TNT), Rusty the dummy and The Warehouse arena.

---

## Testing

```bash
npm test
```

Runs `tests/smoke.mjs`: an end-to-end Playwright test against a throwaway local
server on a free port. **85 checks** cover boot/tutorial/daily bonus, drag +
fling, three starter smashes, KO/bonus/respawn and playfield stability, Mega
Fling, collection sheet (100 cards, filters, detail, purchase, slot picker),
dummies, upgrades, arenas, daily missions completed and claimed through real
gameplay, Mystery Crate, the 10-object collection milestone, settings, save
persistence across reload, service-worker control, offline reload, reset flow,
and zero runtime errors / failed requests. On success it prints
`ALL 85 CHECKS PASSED`; screenshots of key steps are written to
`tests/.artifacts/`.

Requirements and options:

```bash
npm i -D playwright && npx playwright install chromium   # one-time, not bundled
PLAYWRIGHT_MODULE=/abs/path/to/playwright/index.mjs npm test   # custom Playwright location
SMOKE_HEADFUL=1 npm test                                # watch the browser
```

The test takes roughly two minutes (offline/service-worker phases wait on real
timers). The game itself has no dependencies.

---

## Project structure

```
index.html              app shell: HUD, sheets, modals, overlays
styles.css              theme, responsive layout, animations
sw.js                   service worker (precaches the app shell + runtime cache)
manifest.webmanifest    PWA manifest (portrait, standalone, icons, theme colour)
src/
  main.js               controller: input (pointer drag), layout, HUD, sheets, boot
  engine.js             simulation loop, fling handling, scoring, KO, combos, aim
  physics.js            Verlet ragdoll: limbs, constraints, collisions, idle idle-sway
  hazards.js            entities, object behaviours, explosions, hazards, particles, floaters
  render.js             canvas setup, camera/scale, frame composition
  render-fx.js          particles, trails, effects
  draw-actors.js        ragdoll + "Blocky Legend" drawing (original art, Canvas 2D)
  arenas.js             arena backgrounds/rules drawing
  audio.js              Web Audio synthesized sound effects (no samples)
  state.js              save/load, economy, shop, missions, milestones, settings
  catalog.js            the 100 objects, 12 dummies, 6 arenas, upgrades, milestones
  pages.js              HTML builders for the collection sheet, cards, modals
  emoji-list.js         auto-generated list of icon files (used by the service worker)
assets/
  emoji/                138 SVG icons (98 Twemoji object icons + 38 Twemoji UI icons + 2 original)
  custom/               original anvil.svg and wrecking-ball.svg
  icons/                PWA icons: icon.svg, 192, 512, maskable-512, apple-touch-icon
  fonts/                Lilita One + Nunito (WOFF2, SIL OFL 1.1)
tools/
  serve.js              zero-dependency static server (npm start)
  sync-emoji.js         copies Twemoji SVGs → assets/emoji and regenerates src/emoji-list.js
  store-shots.mjs       deterministic store screenshot + feature graphic generator
tests/
  smoke.mjs             85-check end-to-end test (Playwright)
  .artifacts/           screenshots from the last test run (not committed)
screenshots/            gameplay screenshots used by this README (390x844 @2x)
store/
  listing.md            store names, descriptions, keywords, screenshot order, what's new
  privacy-policy.md     privacy policy (fill in contact + host publicly)
  data-safety.md        Play Data Safety, Apple App Privacy, rating questionnaire answers
  credits.md            licenses (Twemoji CC-BY 4.0, fonts OFL 1.1) and attribution duties
  submission-checklist.md  what is ready vs. what you must do to publish
  screenshots/          store images (see below)
```

### Store images

| Folder | Size | Count |
|---|---|---|
| `store/screenshots/shots/play-1080x1920/` | 1080×1920 (Play phone) | 8 |
| `store/screenshots/shots/appstore-1320x2868/` | 1320×2868 (6.9" class) | 9 |
| `store/screenshots/shots/appstore-1290x2796/` | 1290×2796 (6.7" class) | 9 |
| `store/screenshots/feature-graphic-1024x500.png` | 1024×500 (Play feature graphic) | 1 |

They are regenerated by `tools/store-shots.mjs` (see `store/submission-checklist.md` §9).

---

## Offline, saving & updates

- `sw.js` precaches the app shell into cache `rdp-v1.0.0-core` and caches
  same-origin assets on first use (`rdp-v1.0.0-runtime`). Navigations are
  network-first with a cached fallback; assets are cache-first. After one
  online visit the game loads and plays with no connection.
- **Bump `VERSION` in `sw.js`** whenever you ship changes to cached files so
  returning players receive the update.
- The save is a single versioned JSON object in `localStorage`
  (`2d-ragdoll-playground-save-v1`). Defaults are merged in on load, so missing fields
  from older saves fall back safely.

---

## Credits & licensing

- **Gameplay, code, dummies, arenas, audio synthesis, app icon, `anvil.svg` and
  `wrecking-ball.svg`:** original to this project.
- **Icons:** Twemoji v15 artwork (98 object + 38 UI icons, unmodified, renamed)
  © Twitter, Inc and other contributors, licensed **CC-BY 4.0**
  (https://github.com/jdecked/twemoji). Attribution is shown in-game under
  **Settings → About & Credits** and in `store/credits.md` — keep it with any
  redistribution.
- **Fonts:** Lilita One and Nunito, **SIL Open Font License 1.1** (bundled WOFF2
  files in `assets/fonts/`).

Full details and obligations: [`store/credits.md`](store/credits.md).

---

## Publishing & current limits

The game is finished, tested and playable, and the store package (copy,
screenshots, privacy policy draft, compliance answers, checklist) is in
[`store/`](store/). What is **not** included and cannot be produced from this
project alone:

- **Google Play / App Store accounts, signing keys and the actual uploads** —
  these need your developer accounts and a review process.
- **Native install packages (`.aab` / `.ipa`)** — not built here. The intended
  routes are a Bubblewrap Trusted Web Activity or a Capacitor wrapper around
  the same files; step-by-step options are in
  [`store/submission-checklist.md`](store/submission-checklist.md).
- **Public hosting** for the PWA and the privacy-policy URL.
- **Real-phone QA** — automated checks ran in Chromium with mobile emulation
  (390×844) plus layout screenshots at 320×568, 390×844 and 1100×850. A short
  manual pass on real Android/iOS devices is recommended before submitting (see
  the checklist).

No third-party trademarks or characters are used; "Blocky Legend" is an
original in-game term. Before publishing, do a routine name/trademark search
for "2D Ragdoll Playground" in your target markets.
