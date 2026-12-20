<h1 align="center"><img src="public/favicon.svg" width="34" alt=""> Age of Mook</h1>

<p align="center">
  <strong>Seven clans. Three Sacred Sites.</strong><br>
  <a href="https://age-of-mook.dampgrass5.chatgpt.site/"><strong>Play in your browser</strong></a> ·
  <a href="https://github.com/jakeroth0/age-of-mook/releases/download/v0.6.0/Age-of-Mook-0.6.0-Windows-x64.zip"><strong>Download for Windows 0.6.0</strong></a> ·
  <a href="#host-a-lan-game">LAN night</a> ·
  <a href="docs/CLANS.md">Meet the clans</a>
</p>

Build a town, raise an army and send a monk to steal a Bud Light. Age of Mook is a real-time strategy game for up to **six players**. Each clan is based on a friend. That’s why one army fights with a piano and another brings golf balls to a siege.

<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/gameplay/charge.webp">
    <img src="docs/gameplay/charge.gif" width="100%" alt="Blue and orange cavalry charge across the field and clash in the center.">
  </picture>
</p>

## Pick your game

| I want to… | Start here |
| --- | --- |
| Play with friends over the internet | [Create or join a room](#play-online) in your browser. No install. |
| Practice against bots on Windows | [Launch the Windows game](#play-on-windows). It runs offline. |
| Play with friends on the same Wi-Fi or private VPN | One person [hosts the LAN game](#host-a-lan-game). Everyone else opens the invite link. |

**Playing as a group of four?** In the desktop and LAN release, **4v2 co-op** puts up to four people together against two computers. The separately hosted online game has different features and clans.

## Play on Windows

**Windows x64 · Single Player, Sandbox and local multiplayer**

1. [Download Age-of-Mook-0.6.0-Windows-x64.zip](https://github.com/jakeroth0/age-of-mook/releases/download/v0.6.0/Age-of-Mook-0.6.0-Windows-x64.zip) or find it under [Release assets](https://github.com/jakeroth0/age-of-mook/releases/tag/v0.6.0).
2. Right-click the ZIP in File Explorer and choose **Extract All**. Keep the **Game** folder beside the launchers.
3. Run **Host-Age-of-Mook.cmd** to [host a room](#host-a-lan-game). For solo play, run **Play-Age-of-Mook.cmd** or open **Age-of-Mook.html**.
4. In **Single Player**, use **Edit AI players** to choose a clan and difficulty for each computer. **Start battle** plays a normal game. **Sandbox** lets you set up both armies and step forward one second at a time.
5. For help with your first game, turn on **Coach** with the lightbulb. Click the crown to see scores and ages. Press **F9** to change shortcuts.

**Can’t find the game?** GitHub’s **Code → Download ZIP** and **Source code** links contain developer files. The playable Windows build is under **Assets**.

The Windows ZIP includes original music and recorded voices and sound effects by [elevenlabs.io](https://elevenlabs.io/) for noncommercial play. Builds from source use the fallback audio by default.

## Play online

Open [Age of Mook](https://age-of-mook.dampgrass5.chatgpt.site/) and choose **Multiplayer**.

- **Hosting?** Pick **Host a game**, choose your clan and match settings, then click **Create room**. Send your friends the room code. Start the battle once everyone is in.
- **Joining?** Pick **Join a game**, choose a clan, enter the six-character code and click **Join room**.

## Host a LAN game

**Joining a friend?** Open the invitation in Edge or Chrome, pick a clan and click **Join room**. Guests can play without downloading anything. Anyone with the Windows ZIP can host.

1. Connect to the same home network or trusted private VPN.
2. In the extracted folder, double-click **Host-Age-of-Mook.cmd**. The ZIP includes the runtime. Choose the network everyone shares if prompted.
3. Pick a clan and match type, then click **Create room**. Click **Copy message** for an invitation with instructions or **Copy invite link** for the URL.
4. Send the invitation privately, check teams and click **Start battle**. Keep the host PC awake. Press **Ctrl+C** in the host window when done.

If the game doesn’t open automatically, open the private address in the host window. Some guest networks block connections between devices. See [network help](offline/windows/START%20HERE.txt).

## Playing together

| Action | Controls |
| --- | --- |
| Send a message | Enter opens chat. Team matches default to Team. Shift+Enter opens All. |
| Try a taunt | Enter, type `/112`, then Enter. Try `/135` through `/148` for the seven clan jokes and replies. |
| Ping a location | Alt+click the battlefield or minimap. Alt+drag to pick a signal. Add Shift for a private marker. |
| Find the last ping | Alt+J or click the ping in chat. |
| Age up | Press B, choose a path, and click clear ground. Villagers build your landmark. Davis can build both to earn a promotion. |
| Review a battle | Compare scores, inspect milestones and explore 19 charts. Choose **Battles** to see where soldiers fell and how each army and economy changed. **History** saves up to five finished reports here. |

[Features and shortcuts](docs/FEATURES.md) · [Taunt book](docs/TAUNTS.md) · [Ideas for game night](docs/GAME-NIGHT.md)

## Your first battle

![Fort Fairway, with Davis’s scarlet troops on parade, a mill surrounded by farms and a walled town beside the river](docs/fort-fairway.webp)

*Fort Fairway, home of Mook Davis. ROTC at dawn. Golf by noon.*

Your villagers start gathering immediately. Select one and right-click a tree for wood. Build a house before you hit the population limit, then scout the enemy. **Spearmen beat riders, riders beat archers, and archers beat spearmen.**

See a blue can in a gold ring? Send a monk to bring it back to your Monastery for steady income. Bud Lights earn gold only. With **Open victory** enabled, use monks to claim all three Sacred Sites and hold them as a team for two minutes. You can also defend a completed Age IV Monument for two minutes or destroy all enemy Town Centers.

| Steal the relic | Unleash Quakehorn |
| :---: | :---: |
| <picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/gameplay/relic.webp"><img src="docs/gameplay/relic.gif" alt="An orange-robed monk snatches the Bud Light relic just ahead of the blue cavalry."></picture> | <picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/gameplay/quakehorn.webp"><img src="docs/gameplay/quakehorn.gif" alt="Josh’s Quakehorn breathes fire across a line of enemy troops."></picture> |

<sub>Gameplay clips from the Age of Mook v0.4.8 trailer.</sub>

[Native Rust controls](native/README.txt) · [Desktop and LAN guide](offline/README.txt) · [Clan powers and research](docs/CLANS.md) · [Game notes](docs/GAME-NOTES.md)

## Working on the game

Start with [CONTRIBUTING.md](CONTRIBUTING.md) for build commands and [AGENTS.md](AGENTS.md) for the code map, shared rules and tests. If you find a bug, include your edition, version, clan and the steps that reproduce it.
