# Thorn Studio

Dawn Studio's Rust line — public page: https://dawnstudio.app/thorn (end goal, roadmap, honest status, live demo).

- `thorn-lrc/` — crate #1: LRC timed-lyrics parser + "which line is playing at t ms". `cargo test` runs its unit tests.
- `thorn_lrc.wasm` — the shipped build, served as-is by Cloudflare Pages. Rebuild with
  `cargo build --release --target wasm32-unknown-unknown` in `thorn-lrc/` and copy
  `target/wasm32-unknown-unknown/release/thorn_lrc.wasm` here.
- `thorn-lrc.js` — the loader (raw WebAssembly ABI, no bindings generator), used by `thorn.html` and by
- `check-thorn.js` — the seam check (`node thorn/check-thorn.js [wasm]`); CI runs it on the shipped and the freshly built wasm (`.github/workflows/thorn.yml`).
