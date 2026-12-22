# Age of Mook · Game notes

[Play and download](../README.md) · [Clan guide](CLANS.md) · [Build and record gameplay](../CONTRIBUTING.md)

These notes track changes to the game by version. Paths in commands start at the repository root.


## Faster battlefield · browser edition

The field used to repaint its whole landscape, and build a fresh shadow
gradient under every soldier, on every frame. It now keeps finished pictures
and copies them.

- `public/game/ground.js` stores the land, farms, tracks and fog as 512-pixel
  squares at the current zoom. Panning paints only new squares. A change in
  sight or a new farm repaints only the part it touches. During a zoom the last
  picture is stretched, then replaced a few squares at a time.
- `public/game/density.js` keeps each sprite at its exact size on screen once
  the zoom rests, and on whole pixels. Portraits and the offline art tools
  still use the full-size art.
- `muster.js` bakes a soldier and his shadows into one image. `combatfx.js`
  stamps blades, arrows and sparks. Fights with more than 85 effects share a
  few painted impact frames.
- The dark corners are a page layer over the canvas, `.field-shade`.

When adding art to the field, avoid gradients, fonts, clipping and element
sizes (`clientWidth`) inside the frame loop. Paint once, then stamp. The rules
of the game and the 10 Hz simulation are not affected.

## Mook Davis · 0.4.8

Pick **Davis** in either edition to command Fort Fairway. His Army ROTC cadets
pack MREs, collect Medals and practice their shots on the green. Iron Archers
get one extra tile of range. Use **Fore!** to break up a packed formation.
See [the Captain’s guide](CLANS.md#mook-davis) for his troops and deeds.

The roster has seven clans and matches still have up to six players. Start a
fresh LAN room with all players on 0.4.8. The native atlas now stores seven
team colors. Rebuild the full set together with `node native/tools/assets.mjs`,
`node native/tools/farms.mjs` and `node native/tools/quake.mjs`.

## Clan architecture · 0.4.7

The clans have [distinct architecture](CLANS.md#recognize-a-base-by-its-skyline).
The desktop and Windows versions share 112 painted cutouts in
`public/realms.webp`. The sheet uses the rectangles in `public/game/realm-frames.js`.
`public/game/realms.js` places the cutouts at their ground anchors and dyes the
fabric, while `land-art.js` handles the joining walls and gates. The Military
School combines a drill hall and watchtower. Farms still share the same grid
and crops, with unique windmills and mill yards. To rebuild the embedded
Windows sprites after an art change, run `node native/tools/assets.mjs`
before compiling. The desktop packer embeds the same sheet for offline play.
The browser edition downloads one clan at a time from `public/realms/`. Run
`node scripts/web-art.mjs` after changing the sheet.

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

## Choosing a site · browser edition

`canPlace` in `sim.js` judges a site by what its owner can know: terrain and
resources once explored, the team's own buildings anywhere, and a rival's
building only while it is in sight. `plotMap` answers the same question for
every tile at once. The ground shading, the wall planner and the nearest-spot
rule for fingers all read it, and a test compares the two tile for tile. The
order then checks the whole truth (`obscured`) before anybody pays. Never let
the preview read `g.blocked` under the fog, or it gives hidden buildings away.

A new foundation carries `plan` until `breakGround` clears it. While it does,
it is not in `g.blocked` or `g.fences`. Anything that looks for rival buildings
has to skip it. `plannedGrid` adds a team's plans to its passable ground. Wall
crews route by that grid, so they finish on the side they started from.

`build-shade.js` paints the stripes, crosses and edges into the stored squares
of the ground. They are repainted only where the fog or the plots change.

## The battlefield · 0.4.5

Select the Town Center, a Barracks and a Workshop in turn to see the
available recruits and the progress of each building’s queue. Clear
the selection to get more room for orders. On Windows the top bar is
42 pixels high and the selection panel is 98 pixels high. Desktop/LAN
gives the map 61 more pixels of height at 1280 × 720.

This update gave the original six leaders serious portraits. Josh’s Quakehorn has
layered scales and a fire plume that follows its jaws. A small blue
can marks each relic. Monks can still target it inside the gold ring.
The original music plays at peace. Combat brings in percussion, horns
and spatial sounds from visible units.

After changing the relic art, run `node native/tools/relic.mjs`.
Regenerate the score and combat samples with `python3 scripts/audio/score.py`
and `python3 scripts/audio/war.py`. The Windows game embeds these PCM files.
Browsers play MP3s made from them, plus their own set of battle, town and
destruction sounds. The [sound guide](AUDIO.md) covers both and explains how
to swap in recordings.

## Quakehorn and the spellbook · 0.4.4

Josh can train **Quakehorn** from a completed Age III Workshop. Pick
**3** on Windows or **Z** on desktop/LAN. One beast or reservation per
player keeps it a decision even with several Workshops. Crag Titans
still have the longer reach. Mix in spears to protect the beast.

As Husky, press **K**, choose **1**, **2** or **3**, then click the map.
Use **Cycle** to trade a card for the next draw. Camera Flash and the
three schools of magic use the same mana. The [clan guide](CLANS.md)
lists costs, targets and useful openings. Everyone should join a new
LAN room using the same version.

The [shared card catalog](../public/game/cards.js) defines both games.
Run `node scripts/cards.mjs` after a card change and `node native/tools/quake.mjs`
after changing the beast's animation. The two editions share the same portraits. The native atlas is baked with `node native/tools/assets.mjs`.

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
defense blind still helps against towers. Run `node --test tests/behemoth.test.mjs tests/spells.test.mjs` to reproduce the scenarios. These fixed formations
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

The shared [deed catalog](../public/game/deeds.js) supplies both editions.
Run `node scripts/deeds.mjs` after editing it. The test suite checks all
21 triggers and makes sure the Rust text and event order stay in sync.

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

See [the seven clan profiles](CLANS.md) for the friends behind the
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

In the browser edition, what the simulation removes in one tick takes a few
seconds to leave the screen:

- Soldiers and horses fall and lie on the field for about five seconds.
- Buildings smoke below 66% health and burn below 40%. When they are lost,
  they come down from one end in their own dust and leave rubble made of
  their own walls. It clears after about 20 seconds, or at once when somebody
  builds there.
- Walls and siege engines break up in place, and cleared trees topple.
- A falling Town Center, castle or landmark shakes the view for a moment.
- Villagers swing on the beat and chips fly. Builders raise dust, and a
  finished building settles onto its foundation. Flags wave, chimneys smoke
  and now and then a few birds cross the map.

All of this lives in `public/game/aftermath.js` and `public/game/liveliness.js`
and only reads the match. Each seat animates only losses it could see. Every
moving piece is a stored picture, so keep gradients, fonts and clipping paths
out of the frame loop. Busy fights use fewer puffs and there are caps on
fallen soldiers and ruins, with lower ones on phones. The shake, the bounce
and the birds stay off when the device asks for reduced motion.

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
Run the [headless check](../CONTRIBUTING.md#native-windows-game) to compare all seven armies in armies.ppm.
