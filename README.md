# Age of Mook

This snapshot contains two playable editions. The Windows game runs natively in
Rust and includes skirmishes against computer opponents. For six human players
on a local network, use the desktop ZIP edition and its Node.js host.

## Mook Davis · 0.4.8

Pick **Davis** in either edition to command Fort Fairway. His Army ROTC cadets
pack MREs, collect Medals and practice their shots on the green. Iron Archers
get one extra tile of range. Use **Fore!** to break up a packed formation.
See [the Captain’s guide](docs/CLANS.md#mook-davis) for his troops and deeds.

The roster has seven clans and matches still have up to six players. Start a
fresh LAN room with all players on 0.4.8. The native atlas now stores seven
team colors. Rebuild the full set together with `node native/tools/assets.mjs`,
`node native/tools/farms.mjs` and `node native/tools/quake.mjs`.

## Clan architecture · 0.4.7

All seven clans have [distinct architecture](docs/CLANS.md#recognize-a-base-by-its-skyline).
The desktop and Windows versions share 112 painted cutouts in
`public/realms.webp`. The sheet uses the rectangles in `public/game/realm-frames.js`.
`public/game/realms.js` places the cutouts at their ground anchors and dyes the
fabric, while `land-art.js` handles the joining walls and gates. The Military
School combines a drill hall and watchtower. Farms still share the same grid
and crops, with unique windmills and mill yards. To rebuild the embedded
Windows sprites after an art change, run `node native/tools/assets.mjs`
before compiling. The desktop packer embeds the same sheet for offline play.

## The map · 0.4.6

Both editions use an 80 × 80 square grid seen at an angle. When you choose a
building, a local grid follows its snapped footprint. Each farm covers a
2 × 2 square. Click a mill repeatedly with available villagers to plant the
eight surrounding plots. Staggered fields share just the part of the fence
they have in common.

Open land starts without a road network. Building foundations wear the
soil and can create a dirt path to a nearby finished building of the same
player within eight tiles. As villagers harvest, watch for stumps and
disturbed stone and gold deposits. These marks are visual. They do not
change movement, resource yields or the cost of a building.

## The battlefield · 0.4.5

Select the Town Center, a Barracks and a Workshop in turn to see the
available recruits and the progress of each building’s queue. Clear
the selection to get more room for orders. On Windows the top bar is
42 pixels high and the selection panel is 98 pixels high. Desktop/LAN
gives the map 61 more pixels of height at 1280 × 720.

All six leaders have new, serious portraits. Josh’s Quakehorn has
layered scales and a fire plume that follows its jaws. A small blue
can marks each relic. Monks can still target it inside the gold ring.
The original music plays at peace. Combat brings in percussion, horns
and spatial sounds from visible units.

After changing the relic art, run `node native/tools/relic.mjs`.
Regenerate the score and combat samples with `python3 scripts/audio/score.py`
and `python3 scripts/audio/war.py`. Both editions use the same PCM files.

## Quakehorn and the spellbook · 0.4.4

Josh can train **Quakehorn** from a completed Age III Workshop. Pick
**3** on Windows or **Z** on desktop/LAN. One beast or reservation per
player keeps it a decision even with several Workshops. Crag Titans
still have the longer reach. Mix in spears to protect the beast.

As Husky, press **K**, choose **1**, **2** or **3**, then click the map.
Use **Cycle** to trade a card for the next draw. Camera Flash and the
three schools of magic use the same mana. The [clan guide](docs/CLANS.md)
lists costs, targets and useful openings. Everyone should join a new
LAN room using the same version.

The [shared card catalog](public/game/cards.js) defines both games.
Run `node scripts/cards.mjs` after a card change and `node native/tools/quake.mjs`
after changing the beast's animation. Portraits use the same six leaders
in both editions. The native atlas is baked with `node native/tools/assets.mjs`.

### What the balance tests measure

In Age III on the Drillfield, both engines give a lone Quakehorn 113 HP
left against three clustered catapults. Five Mooch riders defeat it in
3.2 s and five Mooch crossbows in 5.7 s. These fights start five tiles
apart with no research. A first volley against a Workshop deals 130 from
one Quakehorn or 447 from three Crag Titans of similar total cost.

In the LAN test, against eight Husky crossbows, Josh's Quakehorn with four
spears wins with three survivors. Ice Snare at the start flips that to one
Husky survivor. Camera Flash once kept whole armies idle for six seconds.
The new two-second troop blind leaves time to fight back. The six-second
defense blind still helps against towers. Run `node --test tests/behemoth.test.mjs
tests/spells.test.mjs` to reproduce the scenarios. These fixed formations
check counters and timing. Human playtesting is still needed for win rates,
especially in team games.

## Clan deeds · 0.4.3

Press **L** in a match to open your clan's story. Complete any of the
three optional deeds to reveal a line from the army. Deeds last one match
and never pay resources, affect combat or change the victory conditions.
A LAN match continues while you read. You can revisit your progress on
the results screen.

For a first run, try Salmon. Let a Piano Bard fire a shot, reach Age II
for Glasses On, then send a Chipking into combat. Listen for the chime
and look for the piano keys at the mill.

The shared [deed catalog](public/game/deeds.js) supplies both editions.
Run `node scripts/deeds.mjs` after editing it. The test suite checks all
18 triggers and makes sure the Rust text and event order stay in sync.
The [private character notes](docs/FRIENDS.md) stay in this repository.

The native scout and archer sight bonuses and the timing of Burd's oil
and Josh's gardens now follow the desktop rules. Native battle effects
include clan ammunition, climbing lines, six power sounds and individual
cues for events such as Tony attacking or the pumpjack starting up.

## Battlefield controls · 0.4.2

Choose a building and move the pointer before spending resources. The preview
shows its actual site, cost and any shortfall. On a wall drag, check the
whole line for a blocked segment before releasing. Right-click to cancel,
including over the minimap.

- **Protect a route.** Preview a watchtower or castle to see its attack
  range. Select it or your Town Center to check coverage during play.
- **Place a camp.** Check which resources or farms gain a bonus within
  seven tiles. Only the strongest qualifying bonus applies. Mooch can also
  see which buildings will count toward the next production bonus.
- **Plan a route.** Hold Shift to queue orders. Select the units again to
  see the route. Right-click with a production building selected to place
  its rally flag. A villager who is only harvesting will start a new
  construction order immediately, even with Shift held.

| Action | Native Windows | Desktop and LAN |
| --- | --- | --- |
| Cycle through idle villagers | Period | Period |
| Jump to the latest attack | J | J |
| Show training and research | Q | Alt+P |

Click a production row to select its building. Click a raid alert to
look at the attack without losing your army selection. The minimap
pulses at the threatened location. LAN shortcuts can be rebound in Controls.
Start a fresh room with the updated LAN host so everyone runs the same rules.

## Harvest & Siege

Buildings, walls and gates now move together when you pan the camera.
The native renderer keeps fractional positions through the final drawing
step. The LAN renderer aligns the landscape and buildings to one origin.

Select villagers and choose **Farm** with **5** on Windows or **Q**, then
**F** in the LAN edition. Click a mill once for one field. Hold Shift
and click the mill once per additional plot. Each click uses 65 wood
and assigns one selected villager. A clear mill fits eight fields.
You can also start in open ground. Adjoining fields share paths and
leave fences at the outer edges. Select a working farm to check its
mill bonus, 15% with a finished mill or 30% after the tools upgrade.

See [the seven clan profiles](docs/CLANS.md) for the friends behind the
armies, their interests, emblems, units, powers and research paths.
Their new lobby lines stay with them when the player changes color.


Select **Open victory** to add two ways to win. Keep three relics in
allied storage for two minutes or defend an Age IV Monument for two
minutes. Destroying the last opposing Town Center still wins either mode.
Both downloads use these rules. The public online service is separate.

- **Build a town.** Mine stone and hunt deer near your starting position.
  One villager can work each renewable farm. Drag wooden or stone
  walls across open ground, then put gates in finished sections. Allies
  can cross. Villagers shelter inside the Town Center, up to seven at a time.
- **Choose a path.** Press T in Windows or B in the browser. Each age
  transition offers two permanent clan bonuses. A choice also unlocks
  one project at a specific building. Salmon can advance through Chorus
  Hall to unlock Perfect pitch at the Archery Range, or Corn Mill to
  unlock Second planting at the Mill. Age choices use the Town Center
  queue. They do not require separate construction.
- **Build an army.** Field armored Guards and battering rams in Age II,
  then train Crossbows to counter Guards and cavalry in Age III. Pair
  Veteran and Elite training with weapons and armor at the Blacksmith.
  University research unlocks in Age IV. The standard 25% military attack
  and 50% trade bonuses apply from Age III onward.
- **Play with friends.** Use a new LAN room. Finish older rooms in their
  original version. A match replay depends on the same simulation and map
  rules across every player and the host.

The shared balance table in `public/game/paths.js` defines 22 common and
42 path-specific research options across the seven clans. Regenerate
`native/src/paths.rs` with `node scripts/paths.mjs` after editing it.

## Animation and color

Both editions use the new unit poses, team-colored buildings and resources.
Spearmen lunge, riders lower their lances, archers loose visible volleys and
bombards recoil into a cloud of smoke. Attack and recovery poses, trails and
impacts follow the simulation. They do not change combat stats. The native
and LAN renderers share the 2D artwork in `public/muster.webp` and the
sprite frame definitions in `public/game/frames.js`.

## Army colors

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
| Davis | Scarlet | #DC3545 |

The lobby keeps manual picks unique, reserves available clan defaults,
and assigns remaining colors to duplicate or displaced seats. The roster
shows each player's actual color before the match. Changing clans resets
the override. Team membership and gameplay are independent of color.

The 2D art uses neutral terracotta, timber and stone. Look for player
colors on standards, roof pennants, awnings, shields, cloaks and equipment.
The small clan emblems keep their own designs. Set colors in
`public/game/colors.js` and regenerate the atlas after changes. The
Windows renderer stores just the pixels affected by each color change.
Run the headless check below to compare all seven armies in armies.ppm.

## Open the source

Extract the source archive and open the Age-of-Mook folder, or use your
checkout. Run the following commands from the repository root.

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

The new takes are `fields`, `woods`, `plans`, `gatehouse`, `shelter`, `breach`
and `crown`. Also available are `village`, `build`, `relic`, `march`, `charge`, `clash`,
`battle`, `siege` and `finale`. Use `--still siege 85` to output a single
raw frame. Frame numbers run from 0 to 179. The gameplay trailer adds
a separate score, sound effects and an end title in editing.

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
