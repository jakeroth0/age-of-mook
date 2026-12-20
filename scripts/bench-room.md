# Browser multiplayer benchmark

These are controlled loopback measurements on one Windows PC. Internet routing, hosting time, the GPU in a friend's machine and display refresh all affect what a player sees. The browser tests used Edge 159.0.4402.72 in six independent headless contexts, each 1100 × 680. The relay used its real SQL queries against an in-memory SQLite database.

## Results

Each cell gives the median and 95th percentile in milliseconds. Each column covers the same five positions in a 3v3 game, with 20 scout orders per position. The sixth player used an impaired connection throughout. The battle test began with 300 additional soldiers fighting near the scouts.

| From local input to event | Advanced opening | Browser opening | Advanced battle | Browser battle |
|---|---:|---:|---:|---:|
| Selection drawn | 5.7 / 14.7 | 5.7 / 15.0 | 13.8 / 127.4 | 13.4 / 59.6 |
| Destination marker drawn | 2.9 / 8.7 | 2.7 / 11.9 | 10.9 / 124.8 | 10.6 / 55.5 |
| First visible movement | 405.4 / 448.4 | 28.0 / 59.3 | 411.1 / 708.1 | 36.4 / 85.2 |
| First server echo | 39.8 / 50.2 | 53.1 / 59.2 | 40.9 / 274.7 | 50.0 / 63.6 |
| Order applied in simulation | 404.1 / 446.9 | 58.6 / 85.6 | 405.5 / 704.2 | 71.8 / 139.7 |
| Movement drawn after a new physics step | 405.4 / 448.4 | 151.9 / 207.1 | 411.1 / 708.1 | 160.2 / 247.1 |

The advanced source used its internet HTTP protocol. The browser build used WebSocket with HTTP for lobby and checkpoints. The first visible movement metric counts the earlier of a predicted scout displacement of at least one CSS pixel from its unpredicted position or a changed sprite position after a new physics step with the order applied. Prediction affects presentation only. The probes measure JavaScript draw calls. They exclude monitor presentation delay. The build comparison includes changes to rendering and gameplay.

- Six simultaneous views drew a median 116 frames/s per normal client in the opening and 53 frames/s in battle, compared with 113 and 53 on the advanced build. With one view rendering and the other five running network and simulation only, the battle drew 141 frames/s and first visible movement took 19.9 / 67.7 ms (20 samples). Six simultaneous views missed the 60 FPS goal in battle and the 30 ms local feedback goal at the 95th percentile.
- Median normal-client RTT measured 49.6 ms in the opening and 48.2 ms in battle with WebSocket. The sixth player's RTT measured 197.3 ms and 203.7 ms. When all six used good connections the first five players applied opening orders in 61.8 / 89.5 ms compared with 58.6 / 85.6 ms with an impaired sixth player. This run showed no group slowdown from the slower peer.
- Median application payload per normal seat was about 3.6 kB/s in the opening and 3.7 kB/s in battle versus 1.9 kB/s in both advanced tests. More frequent confirmations trade bandwidth for responsiveness. Counts include incoming and outgoing JSON but exclude protocol headers, images and other asset loads.
- HTTP fallback retained local movement prediction. First movement took 29.3 / 84.2 ms opening and 38.9 / 96.1 ms in battle. The impaired client lost six requests or replies in each scenario and all six clients finished with identical state. An additional opening test closed the impaired socket, lost four HTTP requests or replies after fallback and finished with all 72 orders applied and identical states.
- Every WebSocket client reported one matching periodic checkpoint in each final comparison and all six serialized final states matched. An earlier stress run with separate delayed send timers produced one divergent state. The harness now preserves strict TCP order during simulated retransmission stalls. The browser client also checks replay cursors before accepting a later time boundary, so it can recover missing updates.

## Completed matches and population

A 4v2 co-op test started four human browser sessions against two Hard bots in Green Valley. Each human issued one scout order, then left the town undefended. The host refreshed after 40 seconds of game time and reclaimed the same seat. Advancing the test database clock let all four clients run naturally to victory. Team 2 won at tick 4986 (8m 19s). All four clients displayed Defeat, saved the same winner and tick with six report rows, and had identical final states. The clock jump speeds up replay and excludes real-time performance measurement. A separate seed-42 simulation of six Standard bots in 3v3 finished in 16m 03s.

The full-cap 3v3 simulation test started 1,200 units and repeated three times. Identical survivors were required. Across 600 ticks, the median was 7.2 ms, p95 13.2 ms and maximum 19.2 ms. At 1,080 or more units p95 was 13.9 ms. This isolates simulation from rendering and networking. The separate full-cap free-for-all stress run peaked at 37.2 ms, above a 30 Hz frame budget of 33.3 ms. Repeating the work 20 or 30 times per second would increase CPU demand and require retiming movement, combat and production. The current build retains a 10 Hz deterministic simulation with independent frame interpolation and bounded visual prediction.

## Reproduce

The opt-in benchmark needs Node 24 with Playwright 1.62.1, locally installed Edge and, for WebSocket, faye-websocket 0.11.4. These are test-only dependencies. Run from the browser checkout with an optional sibling checkout of the frozen advanced source. All probes are injected in memory by a temporary server bound to loopback.

```sh
node scripts/bench-room.mjs ../advanced-edition 20 both http
node scripts/bench-room.mjs . 20 both ws
node scripts/bench-room.mjs . 20 opening ws good
node scripts/bench-room.mjs . 20 battle ws mixed one
node scripts/bench-room.mjs . 20 both http
node scripts/bench-room.mjs . 12 opening cut
node scripts/bench-room.mjs . 20 coop ws
node scripts/bench-six.mjs 3v3
node scripts/bench-six.mjs ffa
```

The six-seat script opens separate contexts, connects through the real client, starts the match and selects the scout from the HUD. Each rendered player issues a synthetic right-button pointer event through the minimap every 695 ms plus driver time. The accelerated combat fixture spawns 50 regular troops per seat and gives the six probe scouts extra health so they can complete all orders. The timing runs end by surrender. The co-op run uses the normal town setup with no fixture units or surrender.

Good connections add 16 ± 4 ms each way, while the impaired profile adds 90 ± 20 ms each way. Loopback overhead and timer scheduling are additional. HTTP impairment drops one in 29 uplinks and one in 31 responses at fixed offsets. WebSocket impairment delays every 23rd downstream frame by an additional 160 ms with ordered delivery. The cut mode closes the sixth socket after four seconds. These application-level impairments approximate loss and retransmission. No live server or outside network is used.
