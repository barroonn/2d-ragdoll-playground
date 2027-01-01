# Credits & Licenses — 2D Ragdoll Playground

2D Ragdoll Playground is built from original code and artwork plus a small set of
openly licensed assets listed below. Everything is bundled locally; the game
loads nothing from third-party servers at runtime.

---

## Original work

| What | Where | License |
|---|---|---|
| Game code — physics, rendering, audio synthesis, UI, tests, tools | `src/`, `index.html`, `styles.css`, `sw.js`, `tools/`, `tests/` | Original to this project |
| Ragdoll characters, "Blocky Legend" designs and accessories | `src/draw-actors.js`, `src/catalog.js` (`RAGDOLLS`) | Original to this project |
| Arena backgrounds and effects | `src/arenas.js`, `src/render.js`, `src/render-fx.js` | Original to this project |
| Sound effects (synthesized at runtime with the Web Audio API — no samples) | `src/audio.js` | Original to this project |
| App icon and splash art | `assets/icons/icon.svg`, `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `apple-touch-icon.png` | Original to this project |
| Two object icons: **Anvil** and **Wrecking Ball** | `assets/custom/anvil.svg`, `assets/custom/wrecking-ball.svg` | Original to this project |
| Store screenshots and feature graphic | `store/screenshots/` | Captures of this project's own build |
| Listing copy, privacy policy, and store documentation | `store/*.md` | Original to this project |

The 12 dummies are original characters ("Blocky Legends"). No third-party
character, franchise, or trademark is used or referenced in the game or its
listing copy.

---

## Twemoji (object + UI icons)

- **What:** 136 SVG files in `assets/emoji/` — 98 object icons and 38 `ui_*`
  icons — are unmodified Twemoji artwork. The remaining 2 (`anvil.svg`,
  `wrecking-ball.svg`) are original and copied from `assets/custom/`.
- **Source:** Twemoji v15.0.0, https://github.com/jdecked/twemoji
  (formerly https://github.com/twitter/twemoji)
- **License:** Creative Commons Attribution 4.0 International (CC-BY 4.0) for
  the graphics — https://creativecommons.org/licenses/by/4.0/
- **Copyright:** Graphics © Twitter, Inc and other contributors.
- **Changes:** none to the artwork itself; files are renamed to stable ids
  (e.g. `bowling_ball.svg`, `ui_coin.svg`) by `tools/sync-emoji.js`.
- **Attribution text** (shown in the in-game About & Credits section and
  repeated here for the store listing):

  > Emoji artwork from Twemoji (https://github.com/jdecked/twemoji),
  > copyright Twitter, Inc and other contributors, licensed under CC-BY 4.0.

A copy of the attribution also ships in `assets/emoji/LICENSE.txt`.

---

## Fonts

| Font | Files | Copyright | License |
|---|---|---|---|
| **Lilita One** | `assets/fonts/lilita-one.woff2` | © 2012 The Lilita One Project Authors (Juan Pablo del Peral, Alejandro Paul / Sudtipos) | SIL Open Font License 1.1 |
| **Nunito** (variable) | `assets/fonts/nunito.woff2` | © 2014 The Nunito Project Authors (Vernon Adams, Cyreal) | SIL Open Font License 1.1 |

- **License text:** https://openfontlicense.org/open-font-license-official-text/
  (SIL OFL 1.1). Both fonts are bundled locally as WOFF2 so the game renders
  identically offline.
- **Changes:** subset/packaging into WOFF2 only; no glyph designs were altered.
- **Reserved Font Names:** the fonts are redistributed unmodified, so the
  reserved names "Lilita One" and "Nunito" may continue to be used with them.

---

## Platform & tools (not redistributed with the game)

- **Node.js** — local static server and test runner.
- **Playwright + Chromium** — end-to-end test harness only; not part of the
  shipped app.
- **`@twemoji/svg` npm package** — used at build time by
  `tools/sync-emoji.js` to copy the Twemoji files into `assets/emoji/`.
  Not needed at runtime.

---

## License obligations in plain terms

1. **Twemoji (CC-BY 4.0):** give appropriate credit, link the license, and
   indicate if changes were made. Credit is shown in-app under
   **Settings → About & Credits**, in this file, and in the store listing
   description/website. (Suggested one-liner for the store listing or website:
   *"Includes Twemoji artwork by Twitter, Inc and other contributors, licensed
   under CC-BY 4.0."*)
2. **Fonts (SIL OFL 1.1):** keep the copyright and license notice with the
   font files. This file serves as that notice; ship a copy of it alongside any
   native build (or link to it from the app's About/Credits screen).
3. **No requirement** is placed on your own original code or artwork by these
   licenses.

---

## How the attribution is shown in the game

The **Settings** sheet contains an **About & Credits** section that reads:
*"Icons: Twemoji graphics v15 (© Twitter, Inc and other contributors, CC-BY
4.0 — github.com/jdecked/twemoji). Original artwork: Anvil, Wrecking Ball,
dummies, arenas and app icon. Fonts: Lilita One and Nunito (SIL Open Font
License 1.1)."* Keep that section visible if you localize or restyle the UI.
