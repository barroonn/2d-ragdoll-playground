# Store Submission Checklist — 2D Ragdoll Playground 1.0.0

This file separates **what is already done and verified in this package** from
**what only you can do** (accounts, signing, hosting, native packaging, and the
actual upload + review). Nothing here requires code changes to the game itself.

---

## 1. Ready now — verified in this build

| Item | Status | Where |
|---|---|---|
| Playable game (portrait, touch-first, PWA) | ✅ | `index.html`, `src/`, `styles.css` |
| Offline play after first load (service worker) | ✅ tested (offline reload passes) | `sw.js` |
| 100 objects / 10 categories, 12 dummies, 6 arenas, 6 upgrade tracks, 5 milestones | ✅ | `src/catalog.js` |
| Automated end-to-end test | ✅ **85 checks passed** (`npm test`) | `tests/smoke.mjs` |
| All 100 objects simulated + render audit (0 runtime errors) | ✅ Playwright audits during development: every object executed through the engine (4 arena hazards deal zero direct damage by design), and every arena × dummy × object rendered without errors | — |
| App icon 512×512 (RGB, no alpha) + 192×192 + maskable 512 + 180×180 Apple touch | ✅ | `assets/icons/` |
| Play screenshots 1080×1920 (8) | ✅ | `store/screenshots/shots/play-1080x1920/` |
| App Store screenshots 1320×2868 (6.9" class, 9) — primary | ✅ | `store/screenshots/shots/appstore-1320x2868/` |
| App Store screenshots 1290×2796 (6.7" class, 9) — fallback | ✅ | `store/screenshots/shots/appstore-1290x2796/` |
| Play feature graphic 1024×500 (RGB, no alpha) | ✅ | `store/screenshots/feature-graphic-1024x500.png` |
| Listing copy (names, descriptions, keywords, what's new) | ✅ | `store/listing.md` |
| Privacy policy draft | ✅ (fill in contact placeholders, host publicly) | `store/privacy-policy.md` |
| Play Data safety + Apple App Privacy + rating answers | ✅ | `store/data-safety.md` |
| Credits and license compliance (Twemoji CC-BY 4.0, OFL fonts) | ✅ in-game + docs | `store/credits.md`, Settings → About & Credits |
| No ads, no IAP, no trackers, no accounts, no third-party network calls | ✅ | — |

Screenshots are real captures from the shipped build (Playwright, 3× pixel
density, seeded mid-game profile: level 10, 23/100 objects, 9 dummies). The
crate "Legendary!" result is a seeded roll so the capture is repeatable; it is
the real crate UI and a real obtainable outcome. They are raw gameplay images
without added captions — add captions/device frames in the consoles if you want.
Regenerate them any time with the generator script described at the bottom of
this file.

---

## 2. What is NOT done and cannot be done from here

| Item | Why | What you need |
|---|---|---|
| Google Play upload | Needs a Play Console account and an upload key | Play Console (US$25 one-time), an `.aab` build, signed |
| App Store upload | Needs an Apple Developer Program membership and Xcode/macOS | Apple Developer Program (US$99/year), an `.ipa` built/signed in Xcode |
| Native Android package (`.aab`/`.apk`) | No JDK/Android SDK in this environment; no signing key | JDK 17 + Android SDK (or PWABuilder / Bubblewrap) — see §3 |
| Native iOS package | Xcode + macOS + signing certificate required | A Mac with Xcode; see §4 |
| Public hosting of the PWA + privacy policy URL | Needs your domain / GitHub Pages / omgithub account | HTTPS host — see §5 |
| Support email / developer name in policy | Must be a real reachable contact | Edit `store/privacy-policy.md` placeholders |
| "2D Ragdoll Playground" name clearance | Not a legal clearance service | Quick trademark search (USPTO/EUIPO/UKIPO) + store name search |
| Real-device QA | Only automated Chromium testing was done here | See §7 manual pass on 2–3 real phones |

> The game itself is finished and runs; these are distribution steps.

---

## 3. Android — recommended path (PWA → Play)

You have two practical options. Both reuse the exact files in this repo.

### Option A — Bubblewrap (Trusted Web Activity, needs the game hosted on HTTPS)

```bash
# one-time
npm i -g @bubblewrap/cli
bubblewrap init --manifest https://YOUR-DOMAIN/manifest.webmanifest
bubblewrap build
```

- Bubblewrap will ask for the package id (suggest `com.YOURNAME.ragdollplayground`),
  app name, signing key (let it generate one, **back it up**) and display mode.
- Publish `assetlinks.json` at `https://YOUR-DOMAIN/.well-known/assetlinks.json`
  with the SHA-256 fingerprint from the generated keystore so the app opens
  full-screen without an address bar. (The manifest `id`, `start_url` and
  `scope` are all `./`, which works for root or sub-path hosting, e.g.
  `https://YOURNAME.github.io/2d-ragdoll-playground/`.)
- Upload the resulting `.aab` to Play Console → Internal testing first.

### Option B — Capacitor (self-contained WebView app, works fully offline, no hosting needed)

Stage only the runtime files into `www/` (do **not** ship `tests/`, `store/`,
`tools/`):

```bash
mkdir -p www && cp -r index.html styles.css manifest.webmanifest sw.js src assets www/
# optional: drop sw.js registration for the native shell, or leave it — WebView serves https://localhost
npm i -D @capacitor/cli @capacitor/core @capacitor/android
npx cap init "2D Ragdoll Playground" com.YOURNAME.ragdollplayground --web-dir=www
npx cap add android
npx cap sync android
npx cap open android        # build → Generate Signed Bundle (.aab)
```

Capacitor notes:
- `www/assets` is ~1.2 MB, so the app is tiny.
- For reliable haptics in a WebView consider `@capacitor/haptics` (optional — the
  game's vibration already degrades gracefully if the WebView blocks
  `navigator.vibrate`).
- Make sure the Android manifest includes `android.permission.VIBRATE` if you
  want haptics; there are no other runtime permissions needed.
- Keep the `www/` copy in sync whenever you change `src/`, `assets/`,
  `styles.css` or `index.html` (re-run the `cp` and `npx cap sync android`).
- **iOS via Capacitor:** same idea on a Mac with Xcode
  (`npx cap add ios`, `npx cap open ios`). Apple's guidelines 4.2 ("minimum
  functionality") and 4.3 (spam) are stricter with plain web wrappers — to be
  safe, bundle all files locally (works offline), keep the status bar/portrait
  lock native, and consider adding native haptics. Review outcome is always at
  Apple's discretion.

### No-JDK alternative

If you don't want to install the Android toolchain, **PWABuilder**
(https://www.pwabuilder.com) can package a hosted PWA as an Android Trusted Web
Activity in the browser and hand you the signing key + `.aab`. It needs the PWA
hosted on HTTPS first.

---

## 4. iOS — App Store path

The App Store does not accept a web URL or PWA. You need:

1. A Mac with Xcode and an Apple Developer Program membership.
2. A WKWebView wrapper built with Capacitor (`npx cap add ios`) or a small
   SwiftUI `WKWebView` project, bundling the staged `www/` files locally so the
   game works offline.
3. Portrait-only orientation, iPhone only (or iPhone + iPad — the layout is
   capped at 520 px wide on tablets and centres, which looks fine, see the
   1100×850 check).
4. Bundle id (suggest `com.YOURNAME.ragdollplayground`), version 1.0.0, build 1.
5. Archive → upload to App Store Connect → TestFlight → submit with the
   screenshots from `store/screenshots/shots/appstore-1320x2868/` (6.9-inch
   slot; use `appstore-1290x2796/` if the console only asks for 6.7-inch).

---

## 5. Hosting the PWA (needed for TWA, optional for Capacitor)

- Any HTTPS static host works: GitHub Pages, omgithub, Netlify, Cloudflare
  Pages, or your own server. The included `tools/serve.js` is for local/LAN
  testing (plain HTTP is fine on `localhost`, not for installing on phones).
- Upload everything **except** `tests/`, `store/`, `.artifacts/`, and
  `node_modules/` — i.e. `index.html`, `styles.css`, `sw.js`,
  `manifest.webmanifest`, `src/`, `assets/`.
- No server-side code, no database, no environment variables are needed.
- Bump `VERSION` in `sw.js` (currently `rdp-v1.0.0`) whenever you change cached
  core files so returning players get the update.
- Host `store/privacy-policy.md` (rendered as HTML) at a public URL and paste it
  into both consoles.

---

## 6. Console walkthrough (short form)

### Google Play Console
1. Create app → name **2D Ragdoll Playground**, default language English, **App**,
   **Free**.
2. **Store presence → Main store listing**: paste from `store/listing.md`; upload
   the 8 screenshots (1080×1920), the 1024×500 feature graphic and the 512×512
   icon.
3. **Policy → App content**:
   - Privacy policy: your hosted URL.
   - App access: "All functionality is available without special access."
   - Ads: **No ads**.
   - Content rating: fill the IARC questionnaire using the table in
     `store/data-safety.md`.
   - Target audience: 13+ / general (see `store/data-safety.md`).
   - Data safety: **No data collected** (see `store/data-safety.md`).
   - Government / financial / health: No.
4. **Testing → Internal testing**: upload the `.aab`, add your own email as a
   tester, install from the opt-in link, then run the manual pass in §7.
5. **Production → Create release** → rollout. First-time apps with a brand-new
   personal developer account may be subject to Play's 12-tester requirement
   for production access — check the current rule in Console.

### App Store Connect
1. Create app → name, primary language, bundle id, SKU.
2. **App Information**: category Games → Arcade (secondary: Casual); content
   rights: "No, it does not contain, show, or access third-party content"
   (apart from CC-BY icon set which is properly credited).
3. **App Privacy**: "Data Not Collected" (see `store/data-safety.md`).
4. **Age rating**: 9+ / cartoon violence (see `store/data-safety.md`).
5. **Version 1.0.0**: paste description, keywords, promotional text, support
   URL; upload screenshots (6.9" set) and icon (1024×1024, no alpha).
6. Build → attach the uploaded build → TestFlight → submit for review.

---

## 7. Manual QA pass before you submit (on real phones)

Only automated Chromium (Playwright, mobile emulation) testing was done in this
environment. Before submitting, do a 10-minute pass on at least one Android
phone (Chrome) and one iPhone (Safari), and on the native wrapper if you build
one:

- [ ] First launch: loading screen finishes, tutorial card shows, **Start**
      dismisses it, daily bonus modal opens (Day 1 claim), then closes.
- [ ] Drag the dummy from the chest and release quickly — it flies off with a
      real fling, the arena stays fixed, no floor jump.
- [ ] Tap the three slots and **SMASH!** — bowling ball, anvil and TNT each
      deal damage, floaters and coins appear, coins tick up.
- [ ] Land a KO — "KNOCKOUT!" banner and "K.O.!" floater show, slow-mo feels
      smooth, banner disappears after the dummy respawns, no frozen UI.
- [ ] **MEGA FLING** launches the dummy high and shows the cooldown on the
      button.
- [ ] Open **Collection** — 5 tabs, 100 object cards, rarity filter chips,
      detail sheet and slot picker work; Mystery Crate animates and reveals a
      new object.
- [ ] Spend coins in **Upgrades** and **Arenas**; switch dummy in **Dummies**;
      complete/claim a **Daily Mission**.
- [ ] Turn the phone / resize the browser — layout reflows, playfield stays
      aligned above the dock, nothing overlaps the notch or home indicator.
- [ ] Install as PWA (Android Chrome → "Add to Home screen"; iOS Safari →
      Share → "Add to Home Screen"), launch from the icon, turn on airplane
      mode, relaunch — the game still loads and saves.
- [ ] Settings: sound/haptics toggles persist; Reset asks for confirmation and
      wipes progress.
- [ ] No horizontal scrolling, no clipped text on a small phone (≈ 360×640 CSS
      px) or a large one.

---

## 8. Version bump checklist for future releases

- [ ] `VERSION` in `sw.js` (e.g. `rdp-v1.0.1`)
- [ ] `version` in `package.json`
- [ ] `manifest.webmanifest` description if features changed
- [ ] `store/listing.md` → "What's new"
- [ ] `store/privacy-policy.md` "Last updated" + `store/data-safety.md` if data
      handling changed
- [ ] Update version string in `index.html` Settings → About & Credits
      (`2D Ragdoll Playground v1.0`)
- [ ] Re-run `npm test` (expect `ALL 85 CHECKS PASSED`)
- [ ] Re-run the screenshot generator if the UI changed

---

## 9. Regenerating the store images

The generator is `tools/store-shots.mjs` (Playwright + Chromium required; it is
not needed to play or ship the game):

```
# 1. serve the game locally
npm start                      # http://localhost:8080

# 2. in another terminal
npm i -D playwright && npx playwright install chromium   # once
node tools/store-shots.mjs     # optional: URL=... PLAYWRIGHT_MODULE=...
```

It rewrites `store/screenshots/shots/{play-1080x1920,appstore-1290x2796,appstore-1320x2868}/`
and `store/screenshots/feature-graphic-1024x500.png` deterministically (seeded
profile, frozen frames at the same simulation step, `Math.random` pinned only
for the crate roll). Review `01`–`09` visually afterwards — in particular that
the dummy is fully visible in `03-mega-frozen` (timing differs slightly by
viewport; the script already accounts for it).
