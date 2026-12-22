# Age of Mook

## Work alongside other contributors

- Read [CONTRIBUTING.md](CONTRIBUTING.md) for setup. Check `git status`, the current branch and open PRs before editing. If you share a checkout with another task, use a separate worktree or coordinate file ownership.
- Start new work from current `main` unless the task targets another branch. Preserve unrelated edits. Stage only the paths you changed and review `git diff --cached --check` before committing.
- Keep real-world references, source photos, private details, credentials and local multiplayer data out of commits, issues and screenshots.

## Find the right code

| Change | Desktop and LAN | Native Rust |
| --- | --- | --- |
| Simulation and combat | `public/game/sim.js` | `native/src/sim.rs` and `native/src/sim/` |
| Lobby and field UI | `public/game/main.js`, `public/game/battle.js`, `app/globals.css` | `native/src/ui.rs` and `native/src/ui/` |
| Multiplayer and packaging | `db/relay.ts`, `offline/`, `scripts/bundle-lan.mjs` | Local skirmishes with bots |
| Art and sound | `public/game/`, `public/audio/` | `native/tools/`, `native/src/draw.rs`, `native/src/sound/` |

## Keep the editions in sync

- Mirror shared rule changes in both simulations. Keep commands deterministic for LAN replays. Use simulation ticks and seeded randomness for gameplay. Seven selectable clans and six match seats are independent counts.
- For roster, art, audio, ability or research work, read the existing design notes in `docs/FRIENDS.md` and [clan guide](docs/CLANS.md). Keep Heron and Mooch distinct. Preserve the approved portraits, unit style and clan emblems when colors change. Update the guide with clan changes.
- Edit the source catalog first. Run the matching generator from the repository root and include its output. Avoid rebuilding unrelated binary assets.

| Source | Command | Generated output |
| --- | --- | --- |
| `public/game/paths.js` | `node scripts/paths.mjs` | `native/src/paths.rs` |
| `public/game/deeds.js` | `node scripts/deeds.mjs` | `native/src/deeds.rs` |
| `public/game/cards.js` | `node scripts/cards.mjs` | `native/src/cards.rs` |
| `public/realms.webp`, `scripts/art/projectiles.webp` | `node scripts/web-art.mjs` | `public/realms/`, `public/projectiles.webp` |
| `public/game/crag-frames.js`, `scripts/crags.mjs` | `node scripts/crags.mjs` | `public/crags.webp` |
| `scripts/audio/foley.js`, `public/audio/*.pcm` | `node scripts/web-audio.mjs` | `public/audio/*.mp3`, `public/game/sound-bank.js` |
| Imports reached from `public/game/main.js` | `node scripts/preloads.mjs` | Module preloads in `offline/index.html` |

For sprite or palette work, review `native/tools/assets.mjs` and the dedicated `farms.mjs`, `quake.mjs` and `relic.mjs` generators. Recompile after changing embedded assets. Check the default and a swapped army color.

## Verify the change

- With Node.js 24+ and `npm ci` completed, run focused tests, then `npm test` for shared or LAN changes. Run `node --test tests/clan-guide.test.mjs` for any clan edit.
- For native or shared changes run `cargo test --locked --offline --manifest-path native/Cargo.toml`. A headless render checks layout. Only claim a Windows launch after actually running the executable on Windows.
- For packaging or lobby work, run `npm run package`, extract the new ZIP and test joining a fresh room. Report what you tested and any gaps.
