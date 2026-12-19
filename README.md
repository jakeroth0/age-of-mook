# Age of Mook

This snapshot contains two playable editions. The Windows game runs natively in
Rust and includes skirmishes against computer opponents. For six human players
on a local network, use the desktop ZIP edition and its Node.js host.

## Army colors in 0.2.0

Select a clan to use its default, then pick a different swatch before
the match if you want to override it. Windows calls the reset button
**Default**. The desktop and LAN edition calls it **Auto**.

| Clan | Default | RGB |
| --- | --- | --- |
| Mook Heron | Lime green | #A3E635 |
| Burd | Navy blue | #183B78 |
| Husky | Pink | #F472B6 |
| Mooch | Orange | #F58224 |
| Salmon | Teal | #14B8A6 |
| Josh | Purple | #974BE3 |

The lobby keeps manual picks unique, reserves available clan defaults,
and assigns remaining colors to duplicate or displaced seats. The roster
shows each player's actual color before the match. Changing clans resets
the override. Team membership and gameplay are independent of color.

The 2D art uses neutral terracotta, timber and stone. Look for player
colors on standards, roof pennants, awnings, shields, cloaks and equipment.
The small clan emblems keep their own designs. Set colors in
`public/game/colors.js` and regenerate the atlas after changes. The
Windows renderer stores just the pixels affected by each color change.
Run the headless check below to compare all six armies in armies.ppm.

## Open the source bundle

With Git installed, run these commands in the directory containing the bundle.
If you already have a checkout, skip to the build you want.

~~~powershell
git clone Age-of-Mook.bundle Age-of-Mook
cd Age-of-Mook
~~~

Run the following commands from the repository root.

## Native Windows game

Install current stable 64-bit Rust with the MSVC toolchain, the Visual Studio
Build Tools workload “Desktop development with C++” and a Windows SDK.
Use Developer PowerShell for Visual Studio so the SDK resource compiler
(rc.exe) can embed the icon and version information. For a Windows GNU
target, install the matching MinGW-w64 linker and windres instead.
The Rust crate has no external dependencies. The repository includes the sprite
atlas, font data and PCM audio that the executable embeds at compile time.
After installing the toolchain you can build offline without Node.js.

~~~powershell
cargo test --locked --offline --manifest-path native/Cargo.toml
cargo build --locked --offline --release --manifest-path native/Cargo.toml
.\native\target\release\age-of-mook.exe
~~~

For a headless rendering check on a development machine, run the following
command. It writes PPM preview images into the current directory.

~~~sh
cargo run --locked --offline --manifest-path native/Cargo.toml -- --check
~~~

## Desktop and LAN edition

Install Node.js 24 with npm. The first install downloads the build tools.
TypeScript and esbuild compile the LAN relay and bundle the desktop client.

~~~sh
npm install
npm test
npm run package
~~~

Extract outputs/Age-of-Mook.zip before playing. Open Age-of-Mook.html for
a self-contained browser skirmish, or use the Play launcher. To host on a
trusted home network, use the Host launcher with Node.js 24 installed and
share the address it prints. See offline/README.txt for launcher instructions.
The online menu links to the public game and needs internet access. The
local skirmish and LAN host work independently of that service.

The tests include the local multiplayer relay and desktop packaging.
Run npm run bench for the six-player simulation benchmark.

## Rebuilding artwork and sound

The checked-in assets are ready to use. After changing the art or fonts, run
the following scripts with the npm dependencies installed.

~~~sh
npm run icons
npm run assets
~~~

The first command renders Lucide icons with React. The second uses
@napi-rs/canvas 0.1.100 to recreate native/assets/atlas.bin and fonts.bin.
Recompile the game after changing embedded assets. Font and icon licenses
are in public/fonts.

Optional audio generation lives in scripts/audio. On Linux, install Python 3,
NumPy and SciPy. For voice generation also install Flite with its English
voices and shared libraries (libflite.so.1). Run python3 scripts/audio/score.py
for the music and python3 scripts/audio/generate.py for the voices. They
replace the PCM tracks in public/audio. Listen to the results before committing.
