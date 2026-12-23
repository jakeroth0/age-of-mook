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
| Guard | 75 | 25 |
| Crossbow | 60 | 40 |
| Catapult | 140 | 140 |
| Battering Ram | 110 | 65 |
| Age II | 350 | 200 |
| Age III | 800 | 500 |

Each villager gathers 1.2 food per second on a farm or berry patch, 1.6 on a hunted deer, or 1 gold at a mine before bonuses. One farmer can work each renewable plot. A mill or mining camp improves gathering by 15% within seven tiles, or 30% with Improved Tools. Only the strongest nearby station counts. Villagers may clear a tree to open a path. Clearing grants no income.

Any explored ground can hold a building, whether or not it is in sight, as in AoE4. Unexplored ground cannot. If something the player has not seen is in the way, the order is refused and costs nothing. A wall leaves out only the sections that would hit it. Loose trees never block a site. The builders clear them, without income, when the work starts.

A foundation is a plan until a villager starts on it. The price is paid at once and the spot is held against the team's other buildings, but units walk through, it sees nothing, and rivals can neither see nor attack it. A wall ordered from across the map is no obstacle until somebody has walked there. When the work starts, friendly units step off on the side that leads home. An enemy on the spot holds the work up for ten seconds. After that the order is called off and refunded. Canceling a plan refunds everything, and a wall drawn in one stroke goes back in one piece.

One villager needs 30 seconds to complete the first landmark and 60 seconds for the second, before clan bonuses. Extra builders speed both up. There are two age choices and one optional project per path. Age III is final. A completed pair gives Davis a promotion even if he builds the partner after advancing. Two pairs earn Captain.

Each town starts beside one gold vein of 2,400 and one berry patch of 2,700. Everything after that lies outside. See [maps and resources](MAPS.md) for the amounts, the distances and the income from Sacred Sites.

The population cap is 200. At the cap a bot commits its idle military immediately. Smaller raids precede a large assault, with earlier pressure on Hard. In 4v2, both defending bots prioritize a watchtower and the AI sends smaller raiding parties during the opening. Friends vs Computers does the same whenever the friends outnumber the computers, and its early raids take turns between the friends within similar reach. Computers pay normal prices. Open victory still requires holding all three Sacred Sites or keeping a completed Monument standing for two minutes. A banked Bud Light provides one gold per second. Relics never start a victory timer. Every Sacred Site pays its owner two gold per second.

## Combat follows Age of Empires 4

Unit health, damage, armor and bonus damage use the published AoE4 values from the [aoe4world data set](https://github.com/aoe4world/data), patch 17.1.12388. Troops here cross the ground at twice AoE4 speed, so attack intervals are half as long. A fight plays out like the AoE4 version at double speed.

| Unit | AoE4 model | Health by age | Damage by age | Reload | Armor melee / ranged |
| --- | --- | --- | --- | ---: | --- |
| Spearman | Spearman | 80 · 90 · 110 | 7 · 8 · 9 | 0.9 s | 0 / 0 |
| Archer | Archer | 60 · 70 · 80 | 4 · 5 · 7 | 0.8 s | 0 / 0 |
| Rider | Horseman | 110 · 125 · 155 | 8 · 9 · 11 | 0.9 s | 0 / 2, then 3 |
| Guard | Man-at-Arms | – · 120 · 155 | – · 10 · 12 | 0.7 s | 3 / 3, then 4 / 4 |
| Crossbow | Crossbowman | – · – · 80 | – · – · 11 | 1.1 s | 0 / 0 |
| Catapult | Mangonel | – · 110 · 130 | – · 14 · 18 | 3.4 s | 0 / 0 |
| Battering Ram | Ram | – · 410 · 410 | – · 90 · 90 | 2.6 s | 0 / 6 |

Troops already on the field gain their new health and damage the moment the clan advances.

| Bonus | Here | AoE4 |
| --- | --- | --- |
| Spearman against riders | 3.5× | 8 + 20, or 3.5× |
| Archer against spearmen | 2× | 5 + 5 |
| Rider against archers, crossbows and siege | 2× | 9 + 9 |
| Crossbow against Guards and Quakehorn | +13 | +10 against heavy units |
| Catapult against archers and crossbows | 2× | 10 + 10 per stone |
| Catapult against buildings | 7× | 10 + 30 per stone |

Each cell gives the seconds one attacker needs to kill a passive target in Age III. The AoE4 figure in parentheses is halved to match the pace.

| Attacker | Spearman | Guard | Archer | Rider | Catapult |
| --- | ---: | ---: | ---: | ---: | ---: |
| Spearman | 10.9 (11.3) | 27.1 (28.1) | 7.3 (7.5) | 3.7 (3.8) | 12.7 (13.1) |
| Guard | 6.4 (6.2) | 13.4 (13.1) | 4.3 (4.1) | 8.5 (8.3) | 7.1 (6.9) |
| Archer | 5.7 (5.7) | 40.9 (41.4) | 8.9 (8.9) | 30.5 (30.9) | 14.5 (14.6) |
| Crossbow | 10.0 (9.6) | 7.8 (9.6) | 7.8 (7.4) | 21.0 (20.2) | 12.2 (11.7) |
| Rider | 8.2 (7.9) | 19.9 (19.3) | 2.8 (2.6) | 12.7 (12.3) | 4.6 (4.4) |

With 2,400 resources on each side in Age III and no player control, spearmen beat riders, riders beat archers, crossbows and catapults, archers beat spearmen, Guards beat spearmen, archers and riders, crossbows edge out Guards and catapults crush archers and crossbows.

Some numbers depart from AoE4 on purpose.

- Catapults cost less and do less than a Mangonel because they fill one population slot instead of three. Their stones still splash 75% of the damage within 2.1 tiles.
- Crossbows get +13 instead of +10 so the counter works without careful kiting.
- Buildings have about half their AoE4 health, so rams deal 90 instead of 200.
- Archers in Age I and catapults in Age II have no AoE4 equivalent. Those values extend the curve down.
- There is no Knight. Riders follow the Horseman. Clan specials, Quakehorn, Planeswalkers and the Bagel Bombard keep their own rules.

## Timing results

All matches use the same simulator as browser play. The times below are game clock readings from deterministic AI play at ten ticks per second. Human decisions, network behavior and rendering can change the experience. No match has a forced end at 25 minutes.

Run `node scripts/playtest-timing.mjs` for 18 Standard bot matches on Green Valley with Open victory and landmark construction. The script rotates all seven clans. Each cell below shows the seed and finish time. All 18 finished. The median was **15m 44s** and 15 of 18 lasted between 15 and 25 minutes. The other three were co-op matches that ended between 14m 30s and 14m 40s. The first Age II completion in each game fell between 2m 55s and 3m 09s. First Age III ranged from 7m 58s to 8m 30s.

| 1v1 | 3v3 | 4v2 co-op |
| --- | --- | --- |
| 1 · 16:05 | 2 · 17:39 | 3 · 14:40 |
| 4 · 16:14 | 5 · 15:46 | 6 · 14:30 |
| 7 · 15:44 | 8 · 15:45 | 9 · 15:07 |
| 10 · 17:33 | 11 · 15:44 | 12 · 15:29 |
| 13 · 22:31 | 14 · 17:13 | 15 · 14:37 |
| 16 · 15:39 | 17 · 15:18 | 18 · 15:00 |

Seed 13 ended by Sacred Sites and the other 17 by conquest. All six seats were AI-controlled in the co-op tests. A separate co-op check with four idle human slots and two Hard bots on seed 9 ended at tick 5137, 8m 33s.

Run `node scripts/playtest-timing.mjs --six` for six additional Standard bot matches in six-player free-for-all. All six ended by conquest. Together with the Green Valley series, 24 of 24 games finished and 21 of 24 landed in the target window. The 30-minute cutoff belongs to the test harness only.

| Seed | Map | Time | Winner |
| ---: | --- | ---: | --- |
| 1 | Green Valley | 18:11 | Burd |
| 2 | The Isles | 17:31 | Mooch |
| 3 | Split River | 16:31 | Salmon |
| 4 | Drillfield | 16:34 | Burd |
| 5 | Duck Pond | 16:45 | Mooch |
| 6 | Stadium Woods | 17:37 | Salmon |

Duels on the six lands with natural walls are in [maps and resources](MAPS.md).

To check the economy, age cap, construction, AI mobilization, relics and finished reports, run `node --test tests/browser-economy.test.mjs tests/clan-guide.test.mjs tests/activity.test.mjs`. The advanced edition in `advanced-v0.6.3-pre.1` has separate expectations for four resources and four ages.
