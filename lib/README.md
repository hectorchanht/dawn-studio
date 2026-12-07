# Dawn shared libs

Served from https://dawnstudio.app/lib/ — every Dawn game loads these by URL and never copies them.

- `dawn-glyph/v1/dawn-glyph.js` — Dawn Glyph Lib: one icon identity per monster, tower, terrain and interface sign. Identity (names in zh/en/ja/ko, element, tier, SVG silhouette on a 24×24 grid) is shared; each game registers its rendering as a variant here.
- `dawn-space/v1/dawn-space.js` — Dawn Space: the one shared module for the static Open* sites' private Space (device-local storage, export / import with malformed copies refused whole, forget, orphans kept and counted, unreadable or blocked storage said out loud, no network, no analytics). A product keeps only its config (storage key, rows source, bridges, strings) and pins this file's MD5 in its own test.js. Seam suite: `node lib/dawn-space/v1/dawn-space.test.js` (`--live` also checks the served copy and every consumer).
- `dawn-map/v1/dawn-map.js` — Dawn Map Lib: terrain identity, fleet-wide terrain meanings (`checkTuning` rejects a game tuning that flips one), and route templates for level generators.

Rules: add a monster or terrain here before any game uses it; no emoji and no single CJK character as a glyph; a breaking change goes into a new `v2/` folder so games already pinned to `v1/` keep working.

Check: `node lib/check-libs.js` and `node lib/dawn-space/v1/dawn-space.test.js` (both run in the dawn-gate workflow).

Consumers: Night Watcher (nightwatcher.dawnstudio.app) — glyph, map. OpenInsurance, OpenDeFi (checklist Space), OpenHealth (shared store under its own appointment sheet) — space.
