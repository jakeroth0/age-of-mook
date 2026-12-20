# Browser multiplayer

A link such as `?room=ABC123` carries only the six-character code. A seat credential stays in that tab’s session storage. Refresh the same tab to return to a room. Use **Leave room** in the lobby or **Surrender** in a match to leave a seat. The simulation continues while another tab reconnects.

## Measuring a game

Click the ping reading beside the game clock or press **Ctrl+Alt+N**. This panel is available in browser multiplayer.

- Ping is the most recent measured round trip on an active sync request, including relay work. Jitter averages the change between samples.
- The input buffer is a per-tab timing target of 50–100 ms. A poor connection cannot raise another player's buffer.
- Last order, median and P95 time the interval from sending a local command to applying that command from the ordered replay. The sample window holds the latest 256 orders and includes any retries. Visual feedback, actual physics movement and the next paint are separate measurements.
- FPS counts render-loop frames. Ticks per second counts simulation progress. A reconnect can run much faster than the normal ten ticks per second to catch up.
- Payload rates count application bytes including JSON framing. They exclude TLS and network headers.
- Checks count successful periodic comparisons. Desyncs count differing reports or a late command behind the confirmed frontier. Rejoin from replay restores the seed and replays the authoritative command list. No player can overwrite another client’s game state by claiming a different checksum.
- A blocked socket upgrade starts the HTTP path. Losing an established socket resumes over HTTP. WebSocket retries wait 1, 2, 4, 8, 16, then 30 seconds. A stable subscription resets that delay after 10 seconds. Reconnection counts include resumed polling, uploads and socket fallback.

## Reviewing a match

In an online match with two or more human players, **Share network stats** is on by default. Uncheck it in Host a game or Join a game to turn off uploads from that browser. Each player chooses separately. Skirmish, sandbox, solo versus bots, LAN and Windows rooms do not send these reports.

After a match, open **Network** on the result screen. Look for the match number, how many players reported, and whether the rows are final or partial. **Samples and traffic** shows how many measurements went into each row. Check counts before drawing conclusions from a high percentile. A dash means there was no measurement. Match history keeps a snapshot in that browser with the last five saved results. A match may be missing its snapshot if the tab closed immediately or the final lookup failed.

- Ping and order show median and 95th percentile over the match. The live panel uses a shorter window. Jitter P95 uses the absolute change between successive active ping samples. Only requests started after the first battlefield simulation frame count toward ping, buffer and jitter. This keeps page setup and map loading out of the in-game timing estimates.
- Relay measures another seat's batch from acceptance to the read that delivered it to this seat. Both timestamps use the same database clock. It excludes travel to and from the relay. Initial replay and catch-up batches are excluded. A controlled two-client test is needed to measure end-to-end delay on another screen.
- FPS shows the median and 10th percentile of visible frame rates. Low FPS with normal ping and order timing points toward local rendering. A single seat with high ping, jitter or socket drops suggests checking its connection. Repeated high relay times across multiple seats on otherwise good connections warrant testing a dedicated room server.
- The browser saves after four seconds, every fifteen seconds, when hidden and at the end. Offline writes can fail. A later cumulative update includes previous samples. Closing or refreshing the page makes a best-effort save. A same-tab reload continues the counters and histograms. Clients submit their own measurements, which are diagnostic only.

The site owner can look up a match by number and approximate time in the Sites database table `browser_network` on binding `DB`. Match on `match_id` and `started`, then compare `seat` (zero-based). The table contains only numeric summaries, timestamps, counts and seat/match identifiers. It has no join codes, tokens, names, IP addresses, chat or orders. Authenticated participants can retrieve their room's reports while their seat is valid. The results page labels seats from the existing game roster. Local history includes that roster. Clearing local history does not delete the site's performance table. Each new first report prunes up to 100 rows older than 14 days. On an idle site records remain until another game triggers cleanup.

## Hosting contract

The Worker sends GET upgrades and POST requests for `/api/browser/v2/rooms` to `browserRequest(env.DB, request)` in [db/browser.ts](../db/browser.ts). Initialize empty browser tables with [db/browser.sql](../db/browser.sql). For an existing v2 database with browser_checks, apply only the new browser_network table and nullable browser_actions.accepted_ms column before deploying the new relay. The hosted Site uses its own matching Drizzle migration. Set `window.mookBrowser=true` before loading [main.js](../public/game/main.js). The existing Windows service, original browser route and local LAN protocol use independent credentials and room tables. Do not mix editions in a game.

D1 sequences each room’s commands. Each authenticated order batch carries a nonce, so concurrent downloads, retries and missing acknowledgements remain safe. Every response contains only the suffix after the requesting seat’s cursor. Authentication and command ownership stay on the relay and in the deterministic simulation. Team chat and pings have their own visibility filters, expiry and cursor.

During active play, a WebSocket subscription renews roughly every 800 ms and the Worker streams a short lease of confirmed updates at a target interval of 45 ms during bursts and 75 ms when quiet. A room clock and replay cursors in the same Worker isolate can prompt an earlier read when another player submits an order. Every lease authenticates independently. Each client sends new commands immediately over the same socket. The Worker reads D1 for the lease because connections can land in different isolates. Cross-worker fan-out is bounded by that read cadence. HTTP fallback uses the same sequencer and a separate immediate upload lane. No placement preference has been set for the existing database. Measure the actual connection before suggesting a region change. The host’s [WebSocket documentation](https://developers.cloudflare.com/workers/runtime-apis/websockets/) describes cross-connection coordination.

## Simulation and recovery

The relay stamps actions one 100 ms tick ahead. A client adapts its position behind this common frontier using measured RTT and jitter. It can apply an order assigned to the current tick as soon as confirmed. Physics waits for authorization to step beyond it. A disconnected peer pauses at the last safe boundary and catches up independently. Only a local sprite can move ahead visually, by at most 0.22 tiles for a direct passable order. That offset fades or disappears as actual movement arrives. Shift-queued commands, opponents and hidden targets are excluded.

Each client samples key economic and unit state every 150 completed ticks, before assigning commands on the next tick. The digest is a lightweight divergence alarm. It samples state and cannot prove complete equality. If peers disagree, use **Rejoin from replay**. The tab reuses its seat credential. No seat token enters the URL.

The simulation remains at 10 Hz. At 20 or 30 Hz, hard-coded training, economic, attack, cooldown, pathfinding, tick-based AI and replay schedules would change unless each rule were retimed. Presentation remains independent of the simulation, with render interpolation and provisional movement. A higher simulation rate needs its own replay protocol and benchmark before deployment.

## Public preview

The live Site runs the existing Cloudflare Worker with a separate browser room schema. Requests from the test PC reached the IAD edge. That header identifies the network edge only. The current Site settings expose no option to pin the database to Northern Virginia. Cloudflare documents its [Eastern North America location hint](https://developers.cloudflare.com/d1/configuration/data-location/) for database creation. The game keeps the existing service and uses no new paid resources.

In the first public preview, a Chrome and WebKit match finished with zero reported desyncs. Twenty Chrome scout orders measured 67 ms median and 102 ms p95 from input to replay application. In a separate one-player room with a bot, 18 WebSocket orders measured 84 and 108 ms. After a deliberate socket closure, 12 HTTPS orders measured 125 and 215 ms. Each connection has its own buffer. These results apply to this PC and route. Friends should check their own connections.

## Verification

On Node 24, run `node --test tests/browser-network-report.test.mjs tests/browser-report-network.test.mjs tests/browser-push.test.mjs tests/browser-stream.test.mjs tests/browser-relay.test.mjs tests/online.test.mjs tests/desktop-relay.test.mjs tests/landmark-relay.test.mjs tests/lan-3v3.test.mjs`. The LAN scenario uses an ephemeral localhost server. All database fixtures are in memory. The suite covers a rejected socket upgrade, a server push from another seat, duplicate submissions after response loss, team visibility, checkpoint divergence and recovery, six-seat reconnects and victory.
