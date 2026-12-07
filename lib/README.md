# Dawn shared libs

Served from https://dawnstudio.app/lib/ — every Dawn game loads these by URL and never copies them.

- `dawn-glyph/v1/dawn-glyph.js` — Dawn Glyph Lib: one icon identity per monster, tower, terrain and interface sign. Identity (names in zh/en/ja/ko, element, tier, SVG silhouette on a 24×24 grid) is shared; each game registers its rendering as a variant here.
- `dawn-space/v1/dawn-space.js` — Dawn Space: the one shared module for the static Open* sites' private Space (device-local storage, export / import with malformed copies refused whole, forget, orphans kept and counted, unreadable or blocked storage said out loud, no network, no analytics). A product keeps only its config (storage key, rows source, bridges, strings) and pins this file's MD5 in its own test.js. Seam suite: `node lib/dawn-space/v1/dawn-space.test.js` (`--live` also checks the served copy and every consumer).
- `dawn-focus-lock/v1/dawn-focus-lock.js` — Dawn Focus Lock: the one GAME FOCUS LOCK (Hector GOLD 2026-11-21). A visible top-corner toggle (44px hit, 22px padlock icon showing the current state), one tap flips it, round start auto-locks, round end releases; while locked the page cannot scroll, rubber-band, pull-to-refresh or pinch-zoom under the board. `DawnFocusLock.mount(host, {label, inline, surface, onChange})` → `roundStart() / roundEnd() / toggle() / locked()`. Seam suite: `node lib/dawn-focus-lock/v1/dawn-focus-lock.test.js` (`--live` also checks the served copy's MD5).
- `dawn-game-settings/v1/dawn-game-settings.js` — Dawn Game Settings: the one ⚙ settings panel (遊戲畫面第一法, Hector 2026-12-01). The first screen belongs to play; language, sound, redeem code / tester unlock, account and system messages live behind one 44px ⚙ in a screen corner, in a bottom sheet. `DawnGameSettings.mount({sections:[{key,sel}], hide, side, top, x, langKey})` MOVES the game's own nodes into the sheet (listeners and ids survive; `#dawnRedeem` is adopted by default) and hides extra copies. Seam suite: `node lib/dawn-game-settings/v1/dawn-game-settings.test.js` (`--live` also checks the served copy's MD5).
- `dawn-map/v1/dawn-map.js` — Dawn Map Lib: terrain identity, fleet-wide terrain meanings (`checkTuning` rejects a game tuning that flips one), and route templates for level generators.

Rules: add a monster or terrain here before any game uses it; no emoji and no single CJK character as a glyph; a breaking change goes into a new `v2/` folder so games already pinned to `v1/` keep working.

Check: `node lib/check-libs.js`, `node lib/dawn-space/v1/dawn-space.test.js` `node lib/dawn-focus-lock/v1/dawn-focus-lock.test.js` and `node lib/dawn-game-settings/v1/dawn-game-settings.test.js` (all run in the dawn-gate workflow).

Consumers: Night Watcher (nightwatcher.dawnstudio.app) — glyph, map, focus-lock. OpenInsurance, OpenDeFi (checklist Space), OpenHealth (shared store under its own appointment sheet) — space.
