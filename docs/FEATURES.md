# Age of Mook · Windows 0.6.2 feature guide

[Download the Windows installer](https://github.com/jakeroth0/age-of-mook/releases/download/v0.6.2/Age-of-Mook-0.6.2-Windows-x64.exe). Run it on Windows 10 or 11 x64 with .NET Framework 4.8 and Microsoft Edge WebView2 Runtime. It installs in your account’s `%LOCALAPPDATA%` folder, creates a desktop shortcut and launches the game in fullscreen.

Use **F11** or the fullscreen button to toggle fullscreen in the app, or **Alt+F4** to exit.

| In the match | How to use it |
| --- | --- |
| Beginner coach | Click the lightbulb or open the battle menu. Coach suggests resource assignments, housing and age-ups. Its button can select a villager or show a choice. You give all orders. Click X to dismiss a suggestion for one minute. |
| Assistant and Auto-help | Browser edition. The assistant replaces the coach: it suggests one good next move, with its price and reason, and one press carries it out. Auto-help trains villagers, adds houses, puts idle villagers to work and finishes forgotten foundations. Both are personal, remembered on the device and send ordinary orders. On from the start on phones, off on a computer. See [how they behave](TOUCH.md#the-assistant-and-auto-help). |
| Live standings | Click the crown. Player colors and ages match the end report. The setting saves locally. Each resource earned adds 0.1 point, rounded down across all income. Population adds 5 per slot, kills and completed buildings 10 each, technologies 15, enemy buildings destroyed 30, age advances 50. Score does not decide victory. |

The Windows app embeds the web game in a C# shell using WebView2. The [optional browser ZIP](https://github.com/jakeroth0/age-of-mook/releases/download/v0.6.2/Age-of-Mook-0.6.2-Windows-x64.zip) uses the same JavaScript simulation. The separate Rust solo game is unchanged. The hosted online edition has its own features. This guide uses Age of Empires IV as a reference for common strategy game features and quality-of-life tools.

**Included** means you can use the feature in this edition. **Partial** means there are limits or different rules. **Unavailable** means the feature is absent from this release. All keys below are Age of Mook defaults.

## Get everyone into a game

In the Windows app, choose **Multiplayer → Host online**, then **Create room**. Share the six characters using **Copy code**. Friends open **Multiplayer** in the same Windows version, enter the code, press **Join by code** and pick **Join room**. Check teams and press **Start battle**. You can all play from different networks.

For a LAN game, choose **Multiplayer → Host LAN** and select the private network shared with your friends. Pick a clan and match type, then click **Create room** and **Copy message**. Send the invitation privately. Guests on the same network or private VPN open the link in Edge or Chrome, choose a clan and click **Join room**. Check teams and click **Start battle**. Keep the host app open and the PC awake.

Using the optional ZIP? Extract it first, then run `Host-Age-of-Mook.cmd` and leave the host window open. See the [ZIP launcher and network instructions](../offline/README.txt).

| Feature | Status | What you can do |
| --- | --- | --- |
| Single Player | Included | Play offline from the desktop shortcut. Choose one to five bots. **Edit AI players** lets you choose a clan and Easy, Standard or Hard separately for each opponent or teammate. |
| Sandbox | Included | Pick a map and clans in Single Player. **Sandbox** starts frozen with AI off and the map revealed. Place either side’s units or buildings, give resources, advance ages, heal armies or toggle AI and fog. Use **Run**, **Freeze** or **+1s**. Town Centers are protected and practice stays out of History. |
| Invitations | Included | Windows Online uses **Copy code** or **Copy message**. LAN hosts can share a link to open in a browser on the same network. |
| Custom games and co-op | Included | Play a duel, free-for-all, 2v2, 3v3, three teams of two or **4v2 co-op**. In the browser edition, **Friends vs Computers** puts up to five friends on one team against one to five computers. The host changes the number and difficulty of computers in the room. In 4v2 up to four friends play together against two computer rivals. Computers fill any remaining team seats. The host picks the bot count in free-for-all. |
| Lobby and teams | Included | Choose a name, clan, army color and team. The host can swap or remove players before starting. |
| Player count and connectivity | Partial | Up to six players including the host. No 4v4, console cross-play, public server browser or automatic matchmaking. |
| Maps | Included | Pick Drillfield, Duck Pond, Stadium Woods, Green Valley, Split River or The Isles. Each uses an 80 × 80 grid. |
| Rejoining and pausing | Partial | Enter the same Windows code on the original PC after a disconnect. On LAN, refresh the original tab and choose **Rejoin**. No new players mid-match. Solo menus pause play. Multiplayer games continue through menus and disconnects. Leaving via the menu surrenders. |
| Learning and challenges | Partial | Use **How to play**, **View roster**, the tech tree and three deeds per clan. No historical campaigns, scripted tutorial missions or medal challenges. |
| Additional modes | Unavailable | No Nomad, Empire Wars or ranked seasons. |
| Online competition | Unavailable | No account parties, map vetoes, skill ratings or leaderboards. |

AoE IV references include the [quickstart guide](https://www.ageofempires.com/news/quickstart-guide-age-of-empires-iv/), [Season Seven modes](https://www.ageofempires.com/news/age-of-empires-iv-season-seven-update-10-0-576/), [team ranked play](https://support.ageofempires.com/hc/en-us/articles/10188320341652-Team-Ranked-Games), [map preferences](https://support.ageofempires.com/hc/en-us/articles/7474019006484-Map-Preferences) and [cross-network play](https://support.ageofempires.com/hc/en-us/articles/24392126344340-Cross-network-and-input-settings-for-Age-IV).

## Talk, ping and coordinate

**Try this in a team game.** Mark a crossing with `Alt` + drag left. Your allies should see **Defend** on the battlefield and minimap. Mark your next gold mine with `Alt+Shift` + click. Only you should see that pin. Click the earlier Defend entry in chat to jump back.

| Feature | Status | How to use it |
| --- | --- | --- |
| Lobby and battle chat | Included | Press `Enter` to open chat. Team battles start on **Team**. Lobbies and free-for-alls start on **All**. Check the audience before sending. `Shift+Enter` opens All, `Enter` sends and `Esc` closes. |
| Private notes | Included | Choose **Only me** for a local message or taunt. There are no direct messages to individual players. |
| Team and personal pings | Included | `Alt` + click the field or minimap for **Look here**. Add `Shift` for a private mark. Solo and free-for-all pings are always private. You can also press `Alt+G` for team or `Alt+H` for yourself, then click. |
| Directional pings | Included | `Alt` + drag right to **Attack**, left to **Defend**, down to **Gather here** or up to **Look here**. The **Ping** menu offers the same choices. Markers fade without moving troops or revealing fog. |
| Jump to a ping | Included | Press `Alt+J` for the latest mark, or click any ping in your chat log. |
| Numbered taunts | Included | Type `/112` for Mook’s tutorial joke. All **148 original Mook calls** from `/1` to `/148` are available immediately. Search the book by number, phrase or category. Use the speaker button to preview privately. On a phone, a [one-tap taunt](TOUCH.md#taunts-on-offer) also appears now and then. See the [complete taunt list](TAUNTS.md). |
| Taunt playback | Partial | A local English speech voice can speak the calls. Without one, expect a sound cue and the words. The game uses its own lines and audio. |
| Chat controls | Included | Mute players, mute taunts, adjust taunt volume or toggle ping sounds. Messages allow 180 characters. The local log holds the latest 100 entries. The host limits each player to five shared messages, taunts or pings combined per four seconds. |
| Voice and account moderation | Unavailable | No microphone chat, push-to-talk, transcription, account blocking or reporting service. |

AoE IV documents [team chat and map signals](https://news.xbox.com/en-us/2021/10/22/age-of-empires-iv-hotkeys-revealed/), [numbered taunts](https://support.ageofempires.com/hc/en-us/articles/10091280315924-Taunts-Cheats), [voice chat](https://support.ageofempires.com/hc/en-us/articles/16126586639380-Voice-Chat) and [player reports](https://support.ageofempires.com/hc/en-us/articles/4408849382676-How-do-I-report-a-player). The [Mook chat](../public/game/communications.js) and [ping controls](../public/game/pings.js) describe this edition’s behavior.

## Read the postgame report

If you are eliminated early, your report shows your own numbers until the match ends. Choose **Spectate** to keep watching. Once the battle ends, compare all players across six tabs or use **View map** to inspect the battlefield.

| Tab | What it shows |
| --- | --- |
| Summary | Score, final age, peak population, units trained, slain and lost, buildings completed and resources gathered. |
| Military | Troops trained, kills, enemy-caused losses, damage, buildings razed and lost, powers and spells. Troops include scouts and exclude villagers, traders and monks. |
| Economy | Food, wood, gold and stone harvested, trade gold, bonuses, stolen resources and total income. Starting supplies and refunds are excluded. |
| Progression | Times and paths for Ages II–IV, upgrades and deeds. Choose a player to see timed milestones including first recruits and buildings of each type, research, first power, first relic and elimination. |
| Charts | Choose one of 19 measures. Each line follows the player's army color. Toggle players, age markers and line patterns. Move the pointer or use the time slider with the keyboard. Click a time in Progression to jump to the nearest sample. |
| Battles | Pick a hotspot, timeline bar or entry in the time list. Inspect local casualties and compare global changes in population, army, villagers and income per minute. **View in charts** highlights the battle on any graph. |

The charts track population, military units, villagers, buildings standing, total income, income per minute, total gathered, reserves, food, wood, gold, stone, trade gold, units slain, units lost, buildings razed, relics held, completed upgrades and age. Sampling starts at five-second intervals and becomes less frequent in long games. The final point includes the end of the battle.

The map groups enemy kills within eight tiles of each fight's center. A gap over 15 seconds starts a new fight, as does reaching 90 seconds. Up to 64 battles are retained, favoring larger clashes. A numbered marker counts units and buildings lost. Select an overlapping fight from the time list. The comparison spans the nearest available samples at least 30 seconds before and after combat, bounded by match start and end. That change includes events elsewhere on the map. Income per minute measures resources earned over the preceding minute, using elapsed time for shorter openings.

**History is partial.** Open **History** on the main menu for up to five completed reports saved locally at the same game address. The app and external browsers have separate storage. Clearing site data removes the reports. There is no account sync, cross-device progression, saved battle playback or replay sharing.

AoE IV references include [timeline and age markers](https://www.ageofempires.com/news/age-of-empires-iv-patch-20249/), [military and civilian graphs](https://www.ageofempires.com/news/age-of-empires-iv-patch-23349/) and [match replays](https://support.ageofempires.com/hc/en-us/articles/9132861789460-Age-IV-Replays). Mook’s [report tabs](../public/game/results.js) use these [counters and sampling rules](../public/game/results-data.js).

## Build, manage and fight

| Feature | Status | Age of Mook rules |
| --- | --- | --- |
| Factions and advancement | Included | [Seven clans](CLANS.md) have distinctive troops, powers and buildings. Press B, choose a clan path and click clear ground. Your selected villagers build its landmark, or the game assigns up to three. Finish the building to advance. Select its foundation and press Delete to cancel for a refund. |
| Davis and paired landmarks | Included | Davis builds 25% faster. Barracks, Ranges, Stables and Workshops within eight tiles of the Town Center or a landmark generate up to four Medals per ten seconds. Build both landmarks for an age to gain a rank. The three promotions improve production, defenses and siege. See the [Chinese civilization reference](https://www.ageofempires.com/games/age-of-empires-iv/civilizations/chinese/) for the inspiration. |
| Economy | Included | Gather food, wood, gold and stone. Hunt deer, forage or farm. Click a mill to place up to eight neighboring farms. Camps and mills boost nearby gathering. Research tools to improve the bonus. |
| Housing and research | Included | Start at 14 population slots. Each house adds eight up to 200. Research at production sites, the Age II blacksmith and the Age IV university. |
| Trade and relics | Included | In Age II, route traders to a scouted trading post or allied market at least six tiles away. Monks bring relics home for one gold per second each. |
| Scouting and combat | Included | Scout through fog and share vision with allies. Counter riders with spears, archers with riders and spears with archers. Use catapults or rams against defenses. |
| Choosing a site | Browser edition | Build on any explored ground, in sight or not, as in Age of Empires IV. Unexplored land is striped and taken ground turns red while you place something. A foundation is a plan at first. It blocks nobody, rivals cannot see or hit it, and canceling returns the full cost. The first villager on the spot makes it solid. |
| Walls and shelter | Included | Drag a wall of up to 24 sections or click its two ends, add gates allies can use and build towers or castles. Right-click the Town Center with up to seven villagers for shelter. Use `Shift` + right-click for repairs or `X` at the Town Center to release villagers. |
| Victory objectives | Included | Destroy every rival Town Center while your side keeps at least one standing. With **Open victory**, hold all three Sacred Sites or protect a completed Age IV Monument for two minutes. Monks capture neutral sites in five seconds. Troops or monks can neutralize a rival site in five uncontested seconds. Click the trophy to check timers. Bud Light relics earn gold only. |
| Naval economy and warfare | Unavailable | Water shapes land routes. There are no fishing fleets, transports or warships. |

Compare the AoE IV [economy and victory guide](https://www.ageofempires.com/news/quickstart-guide-age-of-empires-iv/) and [scouting, counters and naval tactics](https://www.ageofempires.com/news/age-of-empires-iv-tips-to-help-you-get-started/) with the [Mook in-game guide](../public/game/common.js).

## Controls and quality of life

Press `F9` in battle or choose **How to play → Controls → Hotkeys** before starting. Search by action or key and select a row to change it. Choose **Changed** to review only your edits. Conflicting shortcuts offer a swap when possible. Changes save locally for the current game location. Browser shortcuts can take priority.

**Grid** changes the letters shared by training and construction. For example, moving `Q` to `N` changes villager training to `N` and the house shortcut to `N N`. Hold Shift to train five. The command bar and the Hotkeys help tab show your updated keys. Custom macros use the exact keys you typed, so review them after changing bindings.

| Task | Default controls |
| --- | --- |
| Select units | Click or drag a box. Hold `Shift` to add or remove. Double-click or `Ctrl` + click for the same type in view. `Tab` cycles types in a mixed selection. |
| Find idle units | `.` cycles villagers and `,` cycles military. Add `Ctrl` to select all idle units of that kind. `/` cycles scouts, `'` monks and `Y` traders. |
| Find workers by job | `Ctrl+F`, `Ctrl+B`, `Ctrl+G` and `Ctrl+J` cycle food, wood, gold and stone workers respectively. |
| Select an army or workforce | `Ctrl+Shift+C` selects your army and `Ctrl+Shift+V` your villagers. `Ctrl+A` selects units in view and `Ctrl+Shift+A` selects all. |
| Save control groups | `Ctrl` + digit saves. Add `Shift` to append. Press the digit to recall, double-tap to center or use `Shift` + digit to add the group to your selection. |
| Issue orders | Right-click for contextual orders. Hold `Shift` to queue tasks or waypoints. Use `A` for attack-move, `S` stop, `V` hold, `P` patrol and `R` clan power. |
| Expand | `H` then `Q` queues a villager. With villagers selected, press `Q Q` for a house, `Q F` for a farm, `W Q` for barracks, `W W` for a range, `W E` for a stable or `G` for defenses. |
| Manage production | `F1`–`F4` select military, economy, research or Town Center buildings. Right-click to rally. Hold `Shift` to train up to five. `Delete` refunds the last queued item. `Alt+P` opens the global queue. |
| Navigate | Pan with arrows, `Alt+WASD` or middle/right drag. Zoom with the wheel or `+` and `−`. `F5` centers, `Home` follows, `J` jumps to the latest attack and `M` opens the field map. |
| Save camera positions | `Ctrl+F1` through `Ctrl+F8` save locations. Use `Shift` with the same function key to return. |
| Check status and automate | `F6` opens the player list, `B` the tech tree, `L` clan deeds and `F10` the menu. `Alt+1` through `Alt+9` run editable macros. |

## Accessibility and creator tools

| Feature | Status | Scope |
| --- | --- | --- |
| Key remapping | Included | Change named actions, training and construction grid slots, team and all chat, pings, and last event. Numbered control groups, camera bookmarks, panning and escape controls keep their fixed combinations. See the [key list](../public/game/keymap.js). |
| Input and visual cues | Included | Mouse, keyboard and touch controls, fullscreen, selectable army colors, labeled ping icons and chart lines with different dash patterns. |
| Audio and reading support | Partial | Separate sliders for music, unit voices, effects and ambience under **Settings → Audio**, ping sounds and taunt controls. Battle, building and town sounds follow the camera. The [sound guide](AUDIO.md) lists them all. No dedicated menu narration, general chat reader, high-contrast mode or configurable interface text size. |
| Editing and mods | Partial | **Dev Mode** tunes balance in skirmishes and Sandbox. Compare matchups, try examples, review edits, save named presets or exchange codes. Multiplayer matches always use standard rules. No map editor, custom multiplayer rules editor or mod marketplace. |

AoE IV documents [remappable keys](https://support.ageofempires.com/hc/en-us/articles/7473968190356-Fully-Remappable-Keys), [accessibility options](https://www.ageofempires.com/age-iv-accessibility/) and [mod types and the Content Editor](https://support.ageofempires.com/hc/en-us/articles/4417116886932-Introduction-to-Age-of-Empires-IV-Mods).
