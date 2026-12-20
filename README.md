<h1 align="center"><img src="public/favicon.svg" width="34" alt=""> Age of Mook</h1>

<p align="center">
  <strong>Seven clans. Three Sacred Sites.</strong><br>
  <a href="https://github.com/jakeroth0/age-of-mook/releases/download/v0.6.1/Age-of-Mook-0.6.1-Windows-x64.exe"><strong>Download for Windows · 0.6.1</strong></a> ·
  <a href="#host-a-lan-game">Play with friends</a> ·
  <a href="docs/CLANS.md">Meet the clans</a>
</p>

Build a town, raise an army and send a monk to steal a Bud Light. Age of Mook is a real-time strategy game for up to **six players**. Each clan is based on a friend. That’s why one army fights with a piano and another brings golf balls to a siege.

<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/gameplay/charge.webp">
    <img src="docs/gameplay/charge.gif" width="100%" alt="Blue and orange cavalry charge across the field and clash in the center.">
  </picture>
</p>

## Play on Windows

1. [Download Age-of-Mook-0.6.1-Windows-x64.exe](https://github.com/jakeroth0/age-of-mook/releases/download/v0.6.1/Age-of-Mook-0.6.1-Windows-x64.exe) and run it. The installer puts the game in your Windows account’s `%LOCALAPPDATA%` folder, adds a desktop shortcut and starts the game in fullscreen.
2. Choose **Single Player** to practice offline. **Edit AI players** lets you set each computer’s clan and difficulty. Choose **Start battle** for a match or **Sandbox** to experiment with both armies.
3. To [host friends](#host-a-lan-game), choose **Multiplayer → Host LAN**. If a friend is already hosting, open their invitation in Edge or Chrome.

Use **F11** or the fullscreen button to switch between fullscreen and windowed play. **Alt+F4** closes the app. Next time, open **Age of Mook** from your desktop.

**Requirements** · Windows 10 or 11 x64, .NET Framework 4.8 and Microsoft Edge WebView2 Runtime.

**First game?** Turn on **Coach** with the lightbulb. Click the crown to see scores and ages. Press **F9** to change shortcuts.

## Host a LAN game

Anyone with the Windows game can host. Only the host needs the download.

1. Get everyone on the same home network or trusted private VPN.
2. In **Multiplayer → Host LAN**, select the private network everyone shares.
3. Choose a clan and match type, then click **Create room**. For four friends on one team against two computers, choose **4v2 co-op**.
4. Click **Copy message** and send the invitation privately. Friends open the link in Edge or Chrome, choose a clan and click **Join room**.
5. Check the teams and click **Start battle**. Keep the app open and the host PC awake throughout the match.

If a guest can’t connect, check that you selected the same network. Some guest Wi-Fi networks block connections between devices. See [network help](offline/windows/START%20HERE.txt).

## Other ways to play

**Windows browser fallback.** [Download the optional 0.6.1 ZIP](https://github.com/jakeroth0/age-of-mook/releases/download/v0.6.1/Age-of-Mook-0.6.1-Windows-x64.zip), choose **Extract All** and keep the **Game** folder beside the launchers. Double-click **Play-Age-of-Mook.cmd** for solo play or **Host-Age-of-Mook.cmd** for LAN. Leave the host window open during play. GitHub’s **Code → Download ZIP** contains source files. The playable downloads are under [Release assets](https://github.com/jakeroth0/age-of-mook/releases/tag/v0.6.1).

The Windows downloads include original music and recorded voices and sound effects by [elevenlabs.io](https://elevenlabs.io/) for noncommercial play. Builds from source use the fallback audio by default.

## Play online

For internet play without a shared network, open the separate [hosted edition](https://age-of-mook.dampgrass5.chatgpt.site/) and choose **Multiplayer**. That edition has different clans and features.

- **Hosting?** Pick **Host a game**, choose your clan and match settings, then click **Create room**. Send your friends the room code. Start the battle once everyone is in.
- **Joining?** Pick **Join a game**, choose a clan, enter the six-character code and click **Join room**.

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

[Rust solo controls](native/README.txt) · [Browser ZIP guide](offline/README.txt) · [Clan powers and research](docs/CLANS.md) · [Game notes](docs/GAME-NOTES.md)

## Working on the game

Windows 0.6.1 runs the web game inside a C# shell using WebView2. The JavaScript simulation is shared with the browser ZIP. The separate Rust solo edition is unchanged.

Start with [CONTRIBUTING.md](CONTRIBUTING.md) for build commands and [AGENTS.md](AGENTS.md) for the code map, shared rules and tests. If you find a bug, include your edition, version, clan and the steps that reproduce it.
