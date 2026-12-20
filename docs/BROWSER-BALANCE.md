# Browser edition playtest

## Opening

All seven clans start with 280 food, 150 gold, five villagers and a scout. Three villagers gather food and two mine gold. The [clan guide](CLANS.md) lists each clan’s names, abilities and path bonuses. Food and gold use the same underlying prices across clans, with explicit bonuses for Burd’s stations and Salmon’s mill and recruits.

| Purchase | Food | Gold |
| --- | ---: | ---: |
| Villager | 40 | 0 |
| House | 65 | 0 |
| Mill or Mining Camp | 50 | 0 |
| Farm | 0 | 50 |
| Barracks, Archery Range or Stable | 90 | 35 |
| Spearman | 55 | 10 |
| Archer | 45 | 25 |
| Rider | 65 | 30 |
| Catapult | 95 | 100 |
| Age II | 350 | 200 |
| Age III | 800 | 500 |

Each villager gathers 1.2 food per second on a farm or berry patch, 1.6 on a hunted deer, or 1 gold at a mine before bonuses. One farmer can work each renewable plot. A mill or mining camp improves gathering by 15% within seven tiles, or 30% with Improved Tools. Only the strongest nearby station counts. Villagers may clear a tree to open a path. Clearing grants no income.

One villager needs 30 seconds to complete the first landmark and 60 seconds for the second, before clan bonuses. Extra builders speed both up. There are two age choices and one optional project per path. Age III is final. A completed pair gives Davis a promotion even if he builds the partner after advancing. Two pairs earn Captain.

The population cap is 200. At the cap a bot commits its idle military immediately. Smaller raids precede a large assault, with earlier pressure on Hard. In 4v2, both defending bots prioritize a watchtower and the AI sends smaller raiding parties during the opening. They pay normal prices. Open victory still requires holding all three Sacred Sites or keeping a completed Monument standing for two minutes. A banked Bud Light provides one gold per second. Relics never start a victory timer.

## Timing results

All matches use the same simulator as browser play. The times below are game clock readings from deterministic AI play at ten ticks per second. Human decisions, network behavior and rendering can change the experience. No match has a forced end at 25 minutes.

Run `node scripts/playtest-timing.mjs` for 18 Standard bot matches on Green Valley with Open victory and landmark construction. The script rotates all seven clans. Each cell below shows the seed and finish time. All 18 finished. The median was **15m 41s** and 16 of 18 lasted between 15 and 25 minutes. The first Age II completion in each game fell between 2m 56s and 3m 17s. First Age III ranged from 8m 04s to 8m 42s.

| 1v1 | 3v3 | 4v2 co-op |
| --- | --- | --- |
| 1 · 15:29 | 2 · 21:42 | 3 · 15:18 |
| 4 · 17:18 | 5 · 15:39 | 6 · 14:19 |
| 7 · 16:08 | 8 · 17:50 | 9 · 15:03 |
| 10 · 15:38 | 11 · 16:08 | 12 · 15:24 |
| 13 · 15:36 | 14 · 16:12 | 15 · 14:53 |
| 16 · 15:43 | 17 · 16:20 | 18 · 18:22 |

Seed 2 ended by Sacred Sites. The other 17 ended by conquest. The two shortest matches came from four allies against two defenders. All six seats were AI-controlled in these co-op tests. A separate co-op check with four idle human slots and two Hard bots on seed 9 ended at tick 4692, 7m 49s, in two independent runs.

Run `node scripts/playtest-timing.mjs --six` for six additional Standard bot matches in six-player free-for-all. Each ended by conquest. Together with the Green Valley series, 24 of 24 games finished and 22 of 24 landed in the target window. The 30-minute cutoff belongs to the test harness only.

| Seed | Map | Time | Winner |
| ---: | --- | ---: | --- |
| 1 | Green Valley | 15:41 | Davis |
| 2 | The Isles | 16:04 | Mooch |
| 3 | Split River | 19:31 | Husky |
| 4 | Drillfield | 23:36 | Mooch |
| 5 | Duck Pond | 17:28 | Josh |
| 6 | Stadium Woods | 20:18 | Mooch |

To check the economy, age cap, construction, AI mobilization, relics and finished reports, run `node --test tests/browser-economy.test.mjs tests/clan-guide.test.mjs tests/activity.test.mjs`. The advanced edition in `advanced-v0.6.3-pre.1` has separate expectations for four resources and four ages.
