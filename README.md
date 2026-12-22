# Age of Mook · Browser edition

**[Play Age of Mook](https://age-of-mook.dampgrass5.chatgpt.site)**

Pick a clan, enter a name and choose a color. Select **Create room** and send **Copy invite link** to up to five friends. Anyone with the link can join while seats remain. The six-character code also works on the **Join a game** tab. Refresh the same tab to reconnect.

To team up, choose **Multiplayer → Friends vs Computers**. Everyone who joins is on your team, up to five players. In the room the host can set one to five computers and their difficulty, right up to the start. If the room fills up, the next friend takes a computer's seat.

To play each other, choose **Custom Game** and pick free-for-all, 2v2, three teams of two, 3v3 or 4v2 co-op. In team games the computer fills unused seats. For a six-person free-for-all leave **Fill seats** at **No bots**. Select **Start battle** when everyone is ready. Use the fullscreen button in the top bar.

## Your first battle

Five villagers gather food and gold automatically. Click a resource to find a worker, then right-click a new task. Train villagers with H then Q. With a villager selected, build a house with Q then Q, a farm with Q then A and barracks with Q then S. Click the age display to choose a landmark and send villagers to build it. Age III is the last age.

The first gold vein is small. Send your scout around early and build a mining camp at the next vein before the first one is empty. The richest gold lies where the armies meet.

Defeat rivals by destroying their Town Centers. Open victory adds two ways to win. Control all three Sacred Sites for two minutes or protect a completed Monument for two minutes. Every site you hold also pays gold. Monks can bring Bud Lights home for extra gold.

- [Seven clans](docs/CLANS.md), [maps and resources](docs/MAPS.md) and [prices and game lengths](docs/BROWSER-BALANCE.md)
- [Keyboard guide](docs/HOTKEYS.md) and [taunt book](docs/TAUNTS.md)
- [Network diagnostics and recovery](docs/BROWSER-NETWORK.md) and [six-browser benchmark](scripts/bench-room.md)

## Development

Use Node 24 and the locked dependencies. Run `npm ci`, then `npm run dev` for a loopback-only server with temporary rooms and the HTTP transport. Open two browser profiles at http://127.0.0.1:8789/ to test an invite. Run `npm run test:browser` for multiplayer and gameplay checks. The hosted Worker uses the WebSocket route in db/browser.ts and the schema in db/browser.sql. The hosted version also includes the noncommercial recordings credited to elevenlabs.io and the original instrumental loops.

The Windows builds, Rust project, packaging commands and four-age rules are preserved on [advanced-edition](https://github.com/jakeroth0/age-of-mook/tree/advanced-edition). See the [backup notes](docs/ADVANCED-EDITION.md). Windows rooms and browser rooms have independent rules and codes.
