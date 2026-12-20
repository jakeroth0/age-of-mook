<h1 align="center"><img src="public/favicon.svg" width="34" alt=""> Age of Mook</h1>

<p align="center">
  <strong>Seven friends. One relic.</strong><br>
  <a href="https://age-of-mook.dampgrass5.chatgpt.site/"><strong>Play in your browser</strong></a> ·
  <a href="#play-on-windows">Windows setup</a> ·
  <a href="#host-a-lan-game">LAN night</a> ·
  <a href="docs/CLANS.md">Meet the clans</a>
</p>

Build a town, raise an army and send a monk to steal a Bud Light. Age of Mook is a real-time strategy game for up to **six players**. Each clan is based on a friend. That’s why one army fights with a piano and another brings golf balls to a siege.

## Pick your game

| I want to… | Start here |
| --- | --- |
| Play with friends over the internet | [Create or join a room](#play-online) in your browser. No install. |
| Practice against bots on Windows | [Launch the Windows game](#play-on-windows). It runs offline. |
| Play with friends on the same Wi-Fi | One person [hosts the LAN game](#host-a-lan-game). Everyone else opens the invite link. |

**Looking for Davis?** The Windows and LAN editions have all seven clans in v0.4.8. The online game currently has the original six.

## Play on Windows

**64-bit Windows 10 or 11 · Solo against bots · No installer**

1. Download **`Age-of-Mook-0.4.8-Windows.zip`** from the organizer. If you’re using [GitHub Releases](https://github.com/jakeroth0/age-of-mook/releases), look under **Assets** for **`-Windows.zip`**. If no release is listed, ask for the ZIP or [play online](https://age-of-mook.dampgrass5.chatgpt.site/).
2. Open **File Explorer → Downloads**. Right-click the ZIP, choose **Extract All**, then click **Extract**.
3. Open the extracted **Age-of-Mook** folder. Double-click **Age-of-Mook.exe**. If Windows hides extensions, look for **Age-of-Mook** with the type **Application**.
4. Pick a clan, choose **Duel** for a first game and press **Enter**. Press **1** to train a villager or **F2** for the field guide.

**Can’t find the game?** GitHub’s **Code → Download ZIP** and **Source code** links give you the developer files. If you see `native` and `package.json`, get the Windows ZIP from step 1.

**Windows warning?** This preview is unsigned. If you’re unsure of the file’s origin, stop and check with the host or play online.

## Play online

Open [Age of Mook](https://age-of-mook.dampgrass5.chatgpt.site/) and choose **Multiplayer**.

- **Hosting?** Pick **Host a game**, choose your clan and match settings, then click **Create room**. Send your friends the room code. Start the battle once everyone is in.
- **Joining?** Pick **Join a game**, choose a clan, enter the six-character code and click **Join room**.

## Host a LAN game

**Joining a friend?** Open their invite link in a browser, choose a clan and click **Join room**. Only the host needs the ZIP and Node.js.

1. Connect everyone to the same home network. Install [Node.js 24 or newer](https://nodejs.org/en/download) on the host PC.
2. Get **`Age-of-Mook-0.4.8-LAN.zip`** from the organizer or [Releases](https://github.com/jakeroth0/age-of-mook/releases) when available. **Extract All** and open the **Age-of-Mook** folder.
3. Double-click **Host-Age-of-Mook.cmd** to start the server. Leave that window open. If a browser doesn’t open, paste the network address printed in the window into your browser.
4. Choose **Multiplayer → Host a game** if needed. Pick your settings, click **Create room**, then **Copy invite link**. Share the link with up to five friends and click **Start battle** when they’re ready.

**Opened a solo game?** Use **Host-Age-of-Mook.cmd** for a room. **Play-Age-of-Mook.cmd** opens the desktop game.

**Can’t connect?** Check that the link uses the host’s network address. `localhost` only works on the host PC. Keep the host awake during the game. Press **Ctrl+C** in the host window when you’re done.

## Your first battle

![Fort Fairway, with Davis’s scarlet troops on parade, a mill surrounded by farms and a walled town beside the river](docs/fort-fairway.webp)

*Fort Fairway, home of Mook Davis. ROTC at dawn. Golf by noon.*

Your villagers start gathering immediately. Select one and right-click a tree for wood. Build a house before you hit the population limit, then scout the enemy. **Spearmen beat riders, riders beat archers, and archers beat spearmen.**

See a blue can in a gold ring? Send a monk to bring it back to your Monastery for steady income. In a standard match, destroy the enemy Town Centers and protect yours.

[Windows controls](native/README.txt) · [Desktop and LAN guide](offline/README.txt) · [Clan powers and research](docs/CLANS.md) · [Game notes](docs/GAME-NOTES.md)

## Working on the game

Start with [CONTRIBUTING.md](CONTRIBUTING.md) for build commands and [AGENTS.md](AGENTS.md) for the code map, shared rules and tests. If you find a bug, include your edition, version, clan and the steps that reproduce it.
