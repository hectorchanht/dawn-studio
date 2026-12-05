# Dawn shared libs

Served from https://dawnstudio.app/lib/ — every Dawn game loads these by URL and never copies them.

- `dawn-glyph/v1/dawn-glyph.js` — Dawn Glyph Lib: one icon identity per monster, tower, terrain and interface sign. Identity (names in zh/en/ja/ko, element, tier, SVG silhouette on a 24×24 grid) is shared; each game registers its rendering as a variant here.
- `dawn-map/v1/dawn-map.js` — Dawn Map Lib: terrain identity, fleet-wide terrain meanings (`checkTuning` rejects a game tuning that flips one), and route templates for level generators.

Rules: add a monster or terrain here before any game uses it; no emoji and no single CJK character as a glyph; a breaking change goes into a new `v2/` folder so games already pinned to `v1/` keep working.

Check: `node lib/check-libs.js` (runs in the dawn-gate workflow).

Consumers: Night Watcher (nightwatcher.dawnstudio.app).
