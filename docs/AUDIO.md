# Sound guide

The browser game plays three kinds of sound:

- **Cues and surroundings.** Swords, arrows, falling buildings, tools, birds and wind. They are drawn by [`scripts/audio/foley.js`](../scripts/audio/foley.js) and packed into one file, `public/audio/foley.mp3`.
- **Score and unit voices.** `peace.mp3`, `battle.mp3` and `voices.mp3` in `public/audio/`.
- **Recordings you add.** Anything in `public/game/audio-pack.js` replaces the built-in sound of the same name.

Nothing is fetched until a match starts. The four built-in files add up to about 1.7 MB.

## Add your own recordings

A recording replaces a built-in sound as soon as its name is in the pack. You can do one or all of them, in any order.

1. In ElevenLabs, open **Sound Effects**, paste a prompt from the tables below and set the length. Turn **Looping** on for the surroundings. Generate a few and download the best as MP3.
2. Name each file after the first column, for example `effect-cannon.mp3`. For variety add takes as `effect-clash-1.mp3` to `effect-clash-8.mp3`. The game plays them in turn.
3. Trim silence from the start of each file. A sword that starts 0.1 seconds late feels late. Mono at 64 to 96 kbps is plenty.
4. Put the files in one folder and build the pack:

   ~~~sh
   node scripts/audio-pack.mjs path/to/folder
   ~~~

   This writes `public/game/audio-pack.js`. Files that are already in the pack stay unless a new one has the same name.
5. Start a match, listen, and publish `audio-pack.js` with the rest of `public/game/`.

The game evens out the loudness of effects, so quiet and loud recordings can be mixed. Music, voices and surroundings keep the level of the file. Keep the whole pack under about 5 MB for phones. Only use recordings that your plan or license lets you publish.

Old names still work: `music-peace`, `music-battle`, `effect-clash`, `effect-bow`, `effect-shot`, `effect-boom`, `effect-hooves`, `effect-company`, `unit-worker-0` to `unit-trader-2` and `taunt-1` to `taunt-148`.

## Battle

| Name | Built-in | When it plays | Prompt for ElevenLabs | Seconds |
| --- | --- | --- | --- | --- |
| `effect-clash` | 6 × 0.6 s | Melee hits | Single medieval sword strike on a sword, bright steel ring, short, close, no music, no reverb | 0.6 |
| `effect-bow` | 4 × 0.4 s | Arrows leave the bow | Longbow release, string slap and a fast arrow whoosh passing, single shot, dry | 0.5 |
| `effect-shot` | 3 × 0.8 s | Burd marksmen fire | Single flintlock musket shot in an open field, sharp crack, short natural echo | 0.9 |
| `effect-arrow-land` | 3 × 0.4 s | Arrows and shots land | Arrow thudding into a wooden shield, short wobble of the shaft, single hit, dry | 0.5 |
| `effect-hooves` | 3 × 1 s | Riders move and strike | Two horses galloping past on dry earth, close, one second, no whinny | 1 |
| `effect-boom` | 3 × 0.9 s | Catapults let go | Wooden catapult firing, rope release, heavy arm slamming into the crossbar, creak | 1 |
| `effect-cannon` | 3 × 1.7 s | The Bagel Bombard fires | Huge medieval bombard cannon firing outdoors, deep blast with a rolling echo | 2 |
| `effect-siege-land` | 3 × 1.4 s | Siege shots land | Large stone ball smashing into the ground, deep impact, dirt and debris raining down | 1.5 |
| `effect-ram` | 2 × 0.9 s | Rams strike | Battering ram hitting a heavy oak gate once, deep wooden boom, hinges rattle | 1 |
| `effect-company` | 3 × 2 s | A fight breaks out | Group of twenty medieval soldiers shouting a short battle cry together, outdoors, no words | 2 |

## Destruction

| Name | Built-in | When it plays | Prompt for ElevenLabs | Seconds |
| --- | --- | --- | --- | --- |
| `effect-crumble` | 2 × 1.7 s | Stone walls and gates fall | Stone castle wall crumbling, heavy blocks tumbling down, dust settling | 2 |
| `effect-collapse` | 2 × 2 s | Houses, barracks and wooden walls fall, faster and lighter for small ones | Timber house collapsing, beams cracking then crashing down, debris settling | 2 |
| `effect-collapse-large` | 2 × 3.7 s | Town Centers, castles, landmarks and Monuments fall | Massive stone keep collapsing, deep rumble, several floors crashing down one after another, long debris tail | 4 |
| `effect-tree-fall` | 2 × 1.9 s | A cleared tree goes over | Large tree falling in a forest, trunk cracking, branches rushing, heavy thud | 2 |

## Town

| Name | Built-in | When it plays | Prompt for ElevenLabs | Seconds |
| --- | --- | --- | --- | --- |
| `effect-hammer` | 3 × 0.4 s | Villagers build | Single hammer blow on a wooden beam, carpentry, dry, close | 0.4 |
| `effect-chop` | 3 × 0.5 s | Villagers clear trees | Single axe chop into a tree trunk, forest, dry | 0.5 |
| `effect-pick` | 3 × 0.5 s | Villagers mine | Single pickaxe strike on rock, small stone chips falling | 0.5 |
| `effect-harvest` | 3 × 0.5 s | Villagers harvest and forage | Single scythe stroke through dry wheat, soft swish | 0.5 |
| `effect-complete` | 1 × 1.7 s | Your building is finished | Short medieval lute flourish with one warm bell, bright and friendly | 1.5 |
| `effect-birds` | 5 × 1.5 s | Now and then in peacetime | Single songbird call in a quiet meadow, clean, no wind | 1.5 |

## Signals

| Name | Built-in | When it plays | Prompt for ElevenLabs | Seconds |
| --- | --- | --- | --- | --- |
| `effect-raid` | 1 × 3 s | Your town is attacked, at most every 25 seconds | Two rising blasts on a medieval war horn, urgent warning, outdoors | 3 |
| `effect-age` | 1 × 3.9 s | You reach a new age | Short triumphant medieval brass fanfare with timpani, ends on a held chord | 4 |
| `effect-victory` | 1 × 5.2 s | You win | Grand medieval victory fanfare, trumpets, horns, timpani roll, final chord | 5 |
| `effect-defeat` | 1 × 5 s | You lose | Slow, somber low brass with one distant church bell, medieval, fading | 5 |

## Surroundings

These loop. Ask for a steady sound with nothing that stands out, or the ear catches the repeat.

| Name | Built-in | When it plays | Prompt for ElevenLabs | Seconds |
| --- | --- | --- | --- | --- |
| `ambience-wind` | 9 s | Always, stronger when zoomed out | Gentle steady wind over open grassland, no birds, seamless loop | 15 |
| `ambience-water` | 7 s | Near rivers and ponds | Calm shallow stream, steady, seamless loop | 15 |
| `ambience-fire` | 5 s | Near buildings below 40% health | Medium building fire burning steadily, crackle and low roar, seamless loop | 12 |
| `ambience-crowd` | 8 s | When more than nine soldiers fight in view | Large medieval battle heard from far away, hundreds of men shouting, faint steel, steady, seamless loop | 20 |

`ambience-crowd`, `effect-company` and `effect-clash` gain the most from a real recording. Voices and swords are the hardest things to imitate.

## How the mix works

`public/game/earshot.js` reads the match once per tick and decides what this player can hear. Blows get softer toward the edge of the screen and when the camera is far out. Fights just beyond the edge are muffled, and nothing in the fog makes a sound. `public/game/soundscape.js` holds the balance of all cues in one table called `parts`. At most 26 cues play at once, 15 on a phone. When it gets crowded the faintest one makes room.

`public/game/mixer.js` joins music, voices, effects and surroundings. Each has a slider under **Settings → Audio**. Unit voices, taunts, the horn and the fanfares lower everything else for a moment. A limiter keeps the largest battle below the clipping point.

Sound never touches the simulation. It uses no seeded random numbers and sends no orders, so players can have different recordings and sliders in the same match.

On an iPhone the first tap starts the sound. Like other games it stays quiet while the phone is on silent.

## Rebuild the built-in files

~~~sh
node scripts/web-audio.mjs         # cues, score and voices
node scripts/web-audio.mjs cues    # only the cues and public/game/sound-bank.js
node scripts/web-audio.mjs cues out/   # also one WAV per cue, for listening
~~~

This needs FFmpeg with MP3 support, and Playwright with Chromium for the cues. Set `PLAYWRIGHT` to the folder that contains `node_modules/playwright` if it is not installed here. The PCM files beside the MP3s are the originals. The Windows game embeds them, and a browser falls back to them if an MP3 is missing. Change them with the Python scripts in `scripts/audio/`, then run `web-audio.mjs music`.
