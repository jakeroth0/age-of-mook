# Contributing to Age of Mook

[Player setup](README.md) · [Agent instructions](AGENTS.md) · [Game notes](docs/GAME-NOTES.md)

Use a branch for each change. If you don’t have write access, fork the repo and open a pull request against `main`. Check [open pull requests](https://github.com/jakeroth0/age-of-mook/pulls) for overlapping work, especially on the simulation and generated assets.

Run commands from the repository root. Pick the build you need. For shared gameplay changes, check both editions.

## Native Windows game

Install [stable 64-bit Rust](https://rustup.rs/) with the MSVC toolchain, the Visual Studio
Build Tools workload “Desktop development with C++” and a Windows SDK.
Use Developer PowerShell for Visual Studio so the SDK resource compiler
(rc.exe) can embed the icon and version information. For a Windows GNU
target, install the matching MinGW-w64 linker and windres.

The Rust crate has no external dependencies. The repository includes the sprite
atlas, font data and PCM audio that the executable embeds at compile time.
After installing the toolchain you can build offline without Node.js.

~~~powershell
cargo test --locked --offline --manifest-path native/Cargo.toml
cargo build --locked --offline --release --manifest-path native/Cargo.toml
.\native\target\release\age-of-mook.exe
~~~

For a headless rendering check on a development machine, run the following
command. It writes PPM preview images into the current directory. Keep them out of commits.

~~~sh
cargo run --locked --offline --manifest-path native/Cargo.toml -- --check
~~~

## Desktop and LAN edition

Install [Node.js 24 or newer](https://nodejs.org/en/download) with npm. The first command installs the locked dependencies. TypeScript and esbuild compile the relay and bundle the client.

~~~sh
npm ci
npm test
npm run package
~~~

Extract `outputs/Age-of-Mook.zip`. Open `Age-of-Mook.html` inside the extracted folder for a skirmish. To test multiplayer on Windows, run `Host-Age-of-Mook.cmd` and open its invite link in a second browser profile. See the [LAN instructions](offline/README.txt) for other platforms and launchers. The public online game has its own deployment.

Tests cover the LAN relay and ZIP contents. Run `npm run bench` for a six-player simulation benchmark.

## Before opening a pull request

- Review [AGENTS.md](AGENTS.md) for the files that need to change together. Keep generated output with its source.
- Include a short explanation, how to reproduce the change, and which editions and checks you ran. Mention any checks you skipped.
- For UI work, show the result at game size. For balance changes, give a repeatable matchup or a map, seed and opening that demonstrates the difference.
- Leave out local builds, player photos, personal notes, room databases, invite links and credentials. This repository and its issues are public.

<details>
<summary>Recording gameplay and rebuilding art or sound</summary>

## Record gameplay

The native executable can run sixteen deterministic six-second scenarios.
The starting positions, commands and camera paths are staged. Construction,
combat and clan powers use the regular game simulation. The build, battle, shelter and plans
shots retain the HUD. Other takes use a clean spectator view. The recorder
writes silent RGB24 video to standard output at 1280 × 720 and 30 fps.
On Linux, after the release build above, use FFmpeg to encode a take.

~~~sh
./native/target/release/age-of-mook --capture charge | ffmpeg -v warning -f rawvideo -pix_fmt rgb24 -s 1280x720 -framerate 30 -i pipe:0 -c:v libx264 -pix_fmt yuv420p charge.mp4
~~~

Takes include `fields`, `woods`, `plans`, `gatehouse`, `shelter`, `breach`
and `crown`. Also available are `village`, `build`, `relic`, `march`, `charge`, `clash`,
`battle`, `siege` and `finale`. Use `--still siege 85` to output a single
raw frame. Frame numbers run from 0 to 179. The gameplay trailer adds
a separate score, sound effects and an end title in editing.

## Rebuilding artwork and sound

The checked-in assets are ready to use. Use the full sequence below for an icon and atlas refresh. For a small change, use the matching generator in [AGENTS.md](AGENTS.md).

~~~sh
npm run icons
npm run assets
~~~

The first command renders Lucide icons with React. The second uses
@napi-rs/canvas 0.1.100 to regenerate the sprite files in
`native/assets/atlas/` and `native/assets/fonts.bin`. Cargo combines the
sprite files at build time.
Recompile the game after changing embedded assets. Font and icon licenses
are in public/fonts.

Optional audio generation lives in scripts/audio. On Linux, install Python 3,
NumPy and SciPy. For voice generation also install Flite with its English
voices and shared libraries (libflite.so.1). Run python3 scripts/audio/score.py
for the music and python3 scripts/audio/generate.py for the voices. They
replace the PCM tracks in public/audio. Listen to the results before committing.

Browsers play MP3 versions of those tracks and one file with all battlefield
and town sounds. Run node scripts/web-audio.mjs after changing a PCM track or
scripts/audio/foley.js. It needs FFmpeg, and Playwright with Chromium. The
[sound guide](docs/AUDIO.md) lists every sound, how to replace it with a
recording and a prompt for each.

</details>
