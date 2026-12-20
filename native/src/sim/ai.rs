// Every choice goes through the same commands, costs and population checks
// as a human player's. No extra resources, instant builds or hidden timers.
use super::*;

type Point = (f32, f32);
fn pos(e: &Entity) -> Point {
    (e.x, e.y)
}
fn distance2(a: Point, b: Point) -> f32 {
    sqdist(a.0, a.1, b.0, b.1)
}
fn combat(k: Kind) -> bool {
    matches!(k, Spear | Archer | Rider | Siege)
}
impl Game {
    pub(super) fn think(&mut self, p: usize) {
        let me = &self.players[p];
        if me.dead || self.winner.is_some() {
            return;
        }
        let own = || {
            self.entities
                .iter()
                .filter(|e| e.hp > 0 && !e.sheltered && e.p == p)
        };
        let Some(keep) = own().find(|e| e.kind == Keep) else {
            return;
        };
        let (home, town) = (pos(keep), keep.id);
        let workers: Vec<_> = own().filter(|e| e.kind == Worker).map(|e| e.id).collect();
        let troops: Vec<_> = own().filter(|e| combat(e.kind)).map(|e| e.id).collect();
        let mut buildings: Vec<_> = own()
            .filter(|e| e.kind.structure() && e.kind != Keep)
            .map(|e| e.id)
            .collect();
        let foes = || self.entities.iter().filter(|e| self.enemy(p, e));
        // Six free-for-all seats form three opposite pairs. Spread the
        // opening raids among all six players instead of surrounding one.
        let solo = self.players.iter().filter(|q| q.team == me.team).count() == 1;
        let Some(target) = foes()
            .filter(|e| e.kind == Keep)
            .min_by_key(|e| {
                (
                    solo && seat(e.p) != SEATS - 1 - seat(p),
                    e.dist2(home.0, home.1) as u32,
                )
            })
            .map(pos)
        else {
            return;
        };
        // Respond to a rival's active victory timer instead of continuing
        // to raid an unrelated town while the match is about to be decided.
        let target = if self.objectives {
            self.countdowns()
                .into_iter()
                .find_map(|(team, kind, _)| {
                    if team == me.team {
                        return None;
                    }
                    foes()
                        .filter(|e| {
                            self.players[e.p].team == team
                                && if kind == Monument {
                                    e.kind == Monument && e.progress >= 1.
                                } else {
                                    e.stored > 0
                                }
                        })
                        .min_by_key(|e| e.dist2(home.0, home.1) as u32)
                        .map(pos)
                })
                .unwrap_or(target)
        } else {
            target
        };
        let threat = foes()
            .filter(|e| combat(e.kind) && distance2(pos(e), home) < 225.0)
            .min_by(|a, b| distance2(pos(a), home).total_cmp(&distance2(pos(b), home)))
            .map(pos);
        let first = [Barracks, Stable, Stable, Range, Barracks, Range, Range][p];
        let has = |kind| {
            buildings
                .iter()
                .any(|&id| self.entities[id as usize].kind == kind)
        };
        let cans = self.entities.iter().any(|e| e.hp > 0 && e.kind == Relic);
        let farms = own().filter(|e| e.kind == Farm).count();
        let farms_wanted = if me.food < 150 && workers.len() >= 12 {
            workers.len() / 3
        } else {
            1
        };
        let shelter = threat.is_some_and(|v| distance2(v, home) < 85.);
        let needed = [
            (!has(first), first),
            (me.cap < LIMIT && me.pop + me.reserved + 3 >= me.cap, House),
            (p == 0 && !has(School), School),
            (me.age >= 2 && !has(Workshop), Workshop),
            (!has(Barracks), Barracks),
            (!has(Range), Range),
            (!has(Stable), Stable),
            (!has(Mill), Mill),
            (!has(Lumber), Lumber),
            (!has(Mine), Mine),
            (me.age >= 2 && farms < 1, Farm),
            (me.age >= 2 && !has(Blacksmith), Blacksmith),
            (me.age >= 2 && cans && !has(Monastery), Monastery),
            (me.age >= 2 && !has(Tower), Tower),
            (me.age >= 3 && !has(Market), Market),
            (me.age >= 2 && farms < farms_wanted, Farm),
            (
                me.age >= 3 && me.stone >= stone_cost(Castle) && !has(Castle),
                Castle,
            ),
            (
                self.objectives
                    && me.age >= 4
                    && me.stone >= stone_cost(Monument)
                    && !has(Monument),
                Monument,
            ),
            (me.age >= 4 && !has(University), University),
        ]
        .into_iter()
        .find_map(|(need, kind)| need.then_some(kind));
        // Keep at least four escorts per siege engine. Once that escort
        // exists, set aside a full engine's cost before more optional builds.
        let engines = own().filter(|e| e.kind == Siege).count();
        let want_ram = (foes().any(|e| e.kind.barrier() || e.kind == Castle) || engines >= 1)
            && !own().any(|e| e.variant == Some(Variant::Ram));
        let siege = own()
            .find(|e| e.kind == Workshop && e.progress >= 1. && e.queue.is_empty())
            .filter(|_| troops.len() >= 5 * engines + 4 && me.pop + me.reserved < me.cap)
            .map(|e| e.id);
        let needed = needed.filter(|&kind| siege.is_none() || kind == House);
        let aging = keep.queue.iter().any(|j| j.kind == Keep);
        let mut reserve = match me.age {
            1 if !aging && self.tick >= 450 && workers.len() >= 8 => age_cost(1),
            2 if !aging && self.tick >= 1650 && workers.len() >= 10 => age_cost(2),
            3 if !aging && self.tick >= 2900 && workers.len() >= 12 => age_cost(3),
            _ => [0; 3],
        };
        if shelter {
            let mut nearby: Vec<_> = workers
                .iter()
                .copied()
                .filter(|&id| self.entities[id as usize].dist2(home.0, home.1) < 110.)
                .collect();
            nearby.sort_by_key(|&id| self.entities[id as usize].dist2(home.0, home.1) as i32);
            let _ = self.order_for(p, &nearby, home.0, home.1, Some(town), false);
        } else if keep.garrison > 0 || own().any(|u| matches!(u.action, Action::Shelter(_))) {
            let _ = self.unload_for(p, town);
        }
        if reserve[0] > 0 && self.age_for(p).is_ok() {
            reserve = [0; 3];
        }
        if let Some(kind) = self.ai_build(p, home, &workers, &buildings, needed) {
            let price = player_cost(p, kind);
            reserve[1] = price[1];
            if kind == Monument {
                reserve[2] += price[2];
            }
        }
        if let Some(workshop) = siege {
            // Josh only spends surplus stores after assembling an escort.
            // Never save up at the expense of housing or advancing an age.
            if p == 5
                && self.players[p].age >= 3
                && threat.is_none()
                && troops.len() >= 10
                && self.ai_budget(p, Variant::Behemoth.cost(p), reserve)
                && !self.has_behemoth(p)
            {
                let _ = self.specialist_for(p, workshop, Variant::Behemoth);
            } else if want_ram && self.ai_budget(p, Variant::Ram.cost(p), reserve) {
                let _ = self.specialist_for(p, workshop, Variant::Ram);
            } else if self.ai_affords(p, Siege, reserve) {
                let _ = self.train_for(p, workshop, Siege);
            } else {
                let [_, wood, gold] = player_cost(p, Siege);
                reserve[1] += wood;
                reserve[2] += gold;
            }
        }
        self.ai_gather(p, &workers);
        if self.entities[town as usize].queue.is_empty()
            && workers.len() < 15
            && (workers.len() < 8 || self.ai_affords(p, Worker, reserve))
        {
            let _ = self.train_for(p, town, Worker);
        }
        // Favor a counter to nearby armies. If the enemy is not close,
        // recruit the least represented class rather than spamming one unit.
        let mut priority = [0i32; 3];
        for e in self.entities.iter().filter(|e| e.hp > 0 && combat(e.kind)) {
            if e.p == p && e.kind != Siege {
                priority[e.kind as usize - Spear as usize] -= 1;
            } else if self.enemy(p, e) && e.dist2(home.0, home.1) < 400. {
                let counter = match e.kind {
                    Rider => 0,
                    Spear => 1,
                    _ => 2,
                };
                priority[counter] += 2;
            }
        }
        buildings.sort_by_key(|&id| match self.entities[id as usize].kind {
            Barracks => -priority[0],
            Range => -priority[1],
            Stable => -priority[2],
            _ => i32::MAX,
        });
        self.ai_train(p, &buildings, reserve, cans);
        self.ai_orders(p, home, target, threat, &troops);
    }

    fn ai_affords(&self, p: usize, kind: Kind, reserve: [i32; 3]) -> bool {
        self.ai_budget(p, player_cost(p, kind), reserve)
    }
    fn ai_budget(&self, p: usize, price: [i32; 3], reserve: [i32; 3]) -> bool {
        let me = &self.players[p];
        [me.food, me.wood, me.gold]
            .iter()
            .enumerate()
            .all(|(i, &n)| price[i] == 0 || n >= price[i] + reserve[i])
    }

    // Return an outstanding need so military queues cannot spend the last
    // wood while the town saves for its next house or production building.
    fn ai_build(
        &mut self,
        p: usize,
        home: Point,
        workers: &[u32],
        buildings: &[u32],
        need: Option<Kind>,
    ) -> Option<Kind> {
        let worker = workers.iter().map(|&id| &self.entities[id as usize]);
        if worker.clone().any(|e| matches!(e.action, Action::Build(_))) {
            return need;
        }
        let builder = worker
            .filter(|u| !matches!(u.action, Action::Shelter(_)))
            .min_by_key(|e| match e.action {
                Action::Idle => 0,
                Action::Gather(id) if self.entities[id as usize].kind == Farm => 3,
                Action::Gather(_) => 1,
                _ => 2,
            })?
            .id;
        if let Some(site) = buildings
            .iter()
            .map(|&id| &self.entities[id as usize])
            .find(|b| b.progress < 1.0)
        {
            let _ = self.order_for(p, &[builder], site.x, site.y, Some(site.id), false);
            return need;
        }
        let kind = need?;
        if !self.ai_affords(p, kind, [0; 3]) || self.players[p].stone < stone_cost(kind) {
            return need;
        }
        let dir = if home.1 < 40.0 { 1.0 } else { -1.0 };
        // Search near the matching resource first, then expand around the keep.
        if let Some(node) = kind.material().and_then(|k| self.nearest_ai_node(home, k)) {
            let (x, y) = pos(&self.entities[node as usize]);
            if self.build_for(p, &[builder], kind, x, y).is_ok() {
                return None;
            }
        }
        if kind == Farm {
            if let Some((x, y)) = buildings
                .iter()
                .map(|&n| &self.entities[n as usize])
                .find(|b| b.kind == Mill)
                .map(pos)
            {
                if self.build_for(p, &[builder], kind, x, y).is_ok() {
                    return None;
                }
            }
        }
        for r in [4., 7.5, 11., 14.5] {
            for (dx, dy) in [
                (0., r),
                (r, 0.),
                (-r, 0.),
                (r, r),
                (-r, r),
                (0., -r),
                (r, -r),
                (-r, -r),
            ] {
                if self
                    .build_for(p, &[builder], kind, home.0 + dx * dir, home.1 + dy * dir)
                    .is_ok()
                {
                    return None;
                }
            }
        }
        None
    }

    fn nearest_ai_node(&self, pt: Point, kind: Kind) -> Option<u32> {
        self.entities
            .iter()
            .filter(|e| e.hp > 0 && e.kind == kind)
            .min_by(|a, b| distance2(pos(a), pt).total_cmp(&distance2(pos(b), pt)))
            .map(|e| e.id)
    }

    fn ai_gather(&mut self, p: usize, workers: &[u32]) {
        let kinds = [Food, Wood, Gold, Stone];
        let quarry = self.players[p].age >= 2 && workers.len() >= 10 && self.players[p].stone < 300;
        let mut assigned = [0; 4];
        let mut idle = Vec::new();
        for &id in workers {
            match self.entities[id as usize].action {
                Action::Gather(node) => {
                    let target = &self.entities[node as usize];
                    let source = match target.kind {
                        Farm | Deer => Food,
                        k => k,
                    };
                    if let Some(i) = kinds
                        .iter()
                        .position(|&k| k == source && target.hp > 0 && (source != Stone || quarry))
                    {
                        assigned[i] += 1;
                    } else {
                        idle.push(id);
                    }
                }
                Action::Idle => idle.push(id),
                _ => {}
            }
        }
        // Recover a missing resource after a raid takes all of its gatherers.
        if idle.is_empty() && (assigned[..3].contains(&0) || quarry && assigned[3] == 0) {
            for &id in workers {
                if let Action::Gather(node) = self.entities[id as usize].action {
                    if let Some(i) = kinds
                        .iter()
                        .position(|&k| self.entities[node as usize].kind == k)
                    {
                        if assigned[i] > 1 {
                            assigned[i] -= 1;
                            idle.push(id);
                            break;
                        }
                    }
                }
            }
        }
        let ratios = if self.players[p].age < 2 {
            [5, 4, 2, 1]
        } else {
            [5, 4, 3, 1]
        };
        for id in idle {
            let mut order = [0, 1, 2, 3];
            order.sort_by_key(|&i| assigned[i] * 60 / ratios[i]);
            let from = pos(&self.entities[id as usize]);
            for i in order {
                if kinds[i] == Stone && (!quarry || assigned[3] > 0) {
                    continue;
                }
                let dest = if kinds[i] == Food {
                    self.entities
                        .iter()
                        .filter(|e| {
                            e.hp > 0
                                && (matches!(e.kind, Deer | Food)
                                    || e.kind == Farm
                                        && e.p == p
                                        && e.progress >= 1.
                                        && self.farm_free(e.id, id))
                        })
                        .min_by_key(|e| {
                            let dist = distance2(pos(e), from);
                            (
                                dist > 250.,
                                e.kind != Farm,
                                (dist / if e.kind == Deer { 1.6 } else { 1. }) as u32,
                            )
                        })
                        .map(|e| e.id)
                } else {
                    self.nearest_ai_node(from, kinds[i])
                };
                if let Some(node) = dest {
                    let e = &self.entities[node as usize];
                    if self
                        .order_for(p, &[id], e.x, e.y, Some(node), false)
                        .is_ok()
                    {
                        assigned[i] += 1;
                        break;
                    }
                }
            }
        }
    }

    fn ai_train(&mut self, p: usize, buildings: &[u32], reserve: [i32; 3], cans: bool) {
        for &id in buildings {
            let b = &self.entities[id as usize];
            if b.progress < 1. || !b.queue.is_empty() {
                continue;
            }
            let me = &self.players[p];
            // Research one improvement at a time, preserving army and age-up savings.
            if me.age >= 2 && self.tick > 1180 {
                let research = crate::paths::RESEARCH
                    .iter()
                    .enumerate()
                    .find(|(k, t)| {
                        let [f, w, g] = t.cost;
                        t.building == b.kind
                            && me.food >= reserve[0] + f + 45
                            && me.wood >= reserve[1] + w + 35
                            && me.gold >= reserve[2] + g
                            && self.check_tech(p, id, *k).is_ok()
                    })
                    .map(|(k, _)| k);
                if let Some(k) = research {
                    let _ = self.research_for(p, id, k);
                    continue;
                }
            }
            let kind = match b.kind {
                Barracks => Spear,
                Range => Archer,
                Stable => Rider,
                Market
                    if !self
                        .entities
                        .iter()
                        .any(|u| u.hp > 0 && u.p == p && u.kind == Trader) =>
                {
                    Trader
                }
                Monastery
                    if cans
                        && !self
                            .entities
                            .iter()
                            .any(|u| u.hp > 0 && u.p == p && u.kind == Monk) =>
                {
                    Monk
                }
                School => {
                    let choice = match me.age {
                        1 => Archer,
                        2 => Rider,
                        _ => Siege,
                    };
                    if b.auto != choice || b.paused {
                        let _ = self.train_for(p, id, choice);
                    }
                    continue;
                }
                Mill | Lumber | Mine
                    if !b.upgraded && me.food >= reserve[0] + 130 && me.gold >= reserve[2] + 70 =>
                {
                    let _ = self.upgrade_for(p, id);
                    continue;
                }
                _ => continue,
            };
            // Include a few specialists without giving up the core counters.
            let specialist = match kind {
                Spear => Some(Variant::Guard),
                Archer => Some(Variant::Crossbow),
                _ => None,
            }
            .filter(|v| {
                if me.age < v.min_age() || !self.ai_budget(p, v.cost(p), reserve) {
                    return false;
                }
                let mut normal = 0;
                let mut special = 0;
                for u in self
                    .entities
                    .iter()
                    .filter(|e| e.p == p && e.hp > 0 && e.kind == kind)
                {
                    if u.variant == Some(*v) {
                        special += 1;
                    } else {
                        normal += 1;
                    }
                }
                normal >= 2 * (special + 1)
            });
            if let Some(v) = specialist {
                let _ = self.specialist_for(p, id, v);
            } else if self.ai_affords(p, kind, reserve) {
                let _ = self.train_for(p, id, kind);
            }
        }
    }

    fn ai_orders(
        &mut self,
        p: usize,
        home: Point,
        target: Point,
        threat: Option<Point>,
        troops: &[u32],
    ) {
        let idle = |e: &Entity| matches!(e.action, Action::Idle);
        let scout = self
            .entities
            .iter()
            .find(|e| e.p == p && e.kind == Scout && e.hp > 0 && idle(e));
        if let Some(s) = scout {
            let t = if self.tick < 400 { 0.45 } else { 0.8 };
            let x = home.0 + t * (target.0 - home.0);
            let y = home.1 + t * (target.1 - home.1);
            if distance2(pos(s), (x, y)) > 1.0 {
                let _ = self.order_for(p, &[s.id], x, y, None, false);
            }
        }
        let monk = self
            .entities
            .iter()
            .find(|e| e.p == p && e.kind == Monk && e.hp > 0 && idle(e));
        if let Some(m) = monk {
            let dest = if m.carrying {
                self.nearest(p, m.id as usize, Monastery)
                    .or_else(|| self.nearest(p, m.id as usize, Keep))
                    .map(|n| n as u32)
            } else {
                self.nearest_ai_node(pos(m), Relic)
            };
            if let Some(id) = dest {
                let to = &self.entities[id as usize];
                let _ = self.order_for(p, &[m.id], to.x, to.y, Some(id), false);
            }
        }
        if let Some(t) = self
            .entities
            .iter()
            .find(|e| e.p == p && e.hp > 0 && e.kind == Trader && idle(e))
        {
            let partner = self
                .entities
                .iter()
                .filter(|e| {
                    e.hp > 0
                        && (e.kind == Post
                            || (e.kind == Market
                                && e.p != p
                                && !self.enemy(p, e)
                                && e.progress >= 1.))
                })
                .filter(|e| e.dist2(home.0, home.1) >= 144.)
                .min_by(|a, b| a.dist2(home.0, home.1).total_cmp(&b.dist2(home.0, home.1)));
            if let Some(e) = partner {
                let _ = self.order_for(p, &[t.id], e.x, e.y, Some(e.id), false);
            }
        }
        let group: Vec<_> = troops
            .iter()
            .copied()
            .filter(|&id| idle(&self.entities[id as usize]))
            .collect();
        let now = self.tick + 13 * p as u32;
        let raid = now >= 750 && ((now - 750) % 420 < 40 && group.len() >= 3 || group.len() >= 10);
        if !group.is_empty() && (threat.is_some() || raid) {
            let (x, y) = threat.unwrap_or(target);
            let _ = self.order_for(p, &group, x, y, None, true);
        }
        if (p != 4 && self.players[p].cooldown > 0) || self.tick < 400 {
            return;
        }
        // Cast only in contact, and aim Josh's support at wounded allies.
        let rivals: Vec<_> = self
            .entities
            .iter()
            .filter(|e| self.enemy(p, e) && (combat(e.kind) || matches!(e.kind, Worker | Keep)))
            .map(pos)
            .collect();
        for &id in troops {
            let u = &self.entities[id as usize];
            if let Some(&foe) = rivals.iter().find(|&&pt| distance2(pos(u), pt) <= 49.) {
                if p == 4 {
                    self.bot_spell(p, pos(u), foe);
                    break;
                }
                if p == 5 && u.hp == u.max_hp {
                    continue;
                }
                let (x, y) = if p == 5 { pos(u) } else { foe };
                let _ = self.power_for(p, x, y);
                break;
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_clan_pays_for_its_opening_and_resumes_an_abandoned_site() {
        for (p, kind) in [Barracks, Stable, Stable, Range, Barracks, Range, Range]
            .into_iter()
            .enumerate()
        {
            let mut game = Game::new(p, 3);
            let before = &game.players[p];
            let funds = [before.food, before.wood, before.gold];
            game.think(p);
            let me = &game.players[p];
            let after = [me.food, me.wood, me.gold];
            for i in 0..3 {
                assert_eq!(
                    funds[i] - after[i],
                    player_cost(p, Worker)[i] + player_cost(p, kind)[i]
                );
            }
            assert_eq!(me.reserved, 1);
            let site = game
                .entities
                .iter()
                .find(|e| e.p == p && e.kind == kind)
                .unwrap()
                .id;
            let builder = game
                .entities
                .iter_mut()
                .find(|e| e.action == Action::Build(site))
                .unwrap();
            builder.assign(Action::Idle);
            game.think(p);
            assert!(game
                .entities
                .iter()
                .any(|e| e.p == p && e.action == Action::Build(site)));
            assert_eq!(game.players[p].wood, after[1]);
        }
    }

    #[test]
    fn raid_crosses_the_map_instead_of_attacking_a_closer_ally() {
        let mut game = Game::new(0, 1);
        for k in [Spear, Archer, Rider] {
            game.spawn(1, k, 40., 15.);
        }
        game.tick = 737;
        game.think(1);
        let target = &game.entities[game.players[4].keep];
        for u in game.entities.iter().filter(|e| e.p == 1 && combat(e.kind)) {
            let Action::Move(x, y, true) = u.action else {
                panic!("expected an attack move")
            };
            assert!(target.dist2(x, y) < 4.);
        }
    }

    #[test]
    fn a_standard_bot_grows_its_town_and_fields_an_army_without_cheats() {
        let mut game = Game::new(0, 3);
        for _ in 0..1250 {
            game.step();
        }
        let me = &game.players[3];
        assert!(me.age >= 2 && me.cap > 14);
        assert!(me.food >= 0 && me.wood >= 0 && me.gold >= 0);
        for k in [Barracks, Range, Stable, Workshop] {
            assert!(
                game.entities
                    .iter()
                    .any(|e| e.p == 3 && e.kind == k && e.progress >= 1.),
                "missing {k:?}"
            );
        }
        assert!(
            game.entities
                .iter()
                .filter(|e| e.p == 3 && combat(e.kind))
                .count()
                >= 3
        );
        assert_eq!(game.players[0].age, 1);
    }
}
