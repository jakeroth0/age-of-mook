// Orders share the same fixed-step simulation as combat and production.
// The HUD only reads these waypoints. It never advances jobs or targets.
use super::*;

const ORDER_LIMIT: usize = 24;

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Waypoint {
    pub x: f32,
    pub y: f32,
    pub target: Option<u32>,
    pub hostile: bool,
    pub work: bool,
    pub rally: bool,
}

impl Kind {
    pub fn rallies(self) -> bool {
        matches!(
            self,
            Keep | Barracks | Range | Stable | Workshop | Monastery | Market | School
        )
    }
}

impl Entity {
    pub fn idle_worker(&self) -> bool {
        self.kind == Worker
            && self.hp > 0
            && !self.sheltered
            && self.action == Action::Idle
            && self.pending.is_empty()
    }
    pub fn gather_target(&self) -> Option<u32> {
        match self.action {
            Action::Gather(id) => Some(id),
            _ => None,
        }
    }
    pub(crate) fn queue_full(&self) -> bool {
        self.pending.len() >= ORDER_LIMIT
    }
    // Explicit player commands replace the whole route unless Shift is down.
    // Internal changes (e.g. a monk returning a relic) use assign and retain it.
    pub(super) fn schedule(&mut self, action: Action, shift: bool) {
        // A lone harvesting job can last minutes or forever. Start a newly
        // placed building now, but never jump over an explicit waypoint.
        let start_construction = matches!(action, Action::Build(_))
            && matches!(self.action, Action::Gather(_))
            && self.pending.is_empty();
        if shift && self.action != Action::Idle && !start_construction {
            self.pending.push_back(action);
        } else {
            self.pending.clear();
            self.assign(action);
        }
    }
}

impl Game {
    pub fn order_with_shift(
        &mut self,
        ids: &[u32],
        x: f32,
        y: f32,
        target: Option<u32>,
        attack_move: bool,
        shift: bool,
    ) -> Outcome {
        let p = self.human;
        if !attack_move
            && !ids
                .iter()
                .any(|&id| self.owned(p, id as usize) && self.entities[id as usize].kind.unit())
        {
            return self.set_rally(ids, x, y, target);
        }
        self.schedule_units(p, ids, (x, y), target, attack_move, shift)
    }

    fn set_rally(&mut self, ids: &[u32], x: f32, y: f32, target: Option<u32>) -> Outcome {
        if !valid(x, y) {
            return Err("Choose a point inside the map");
        }
        if target.is_some_and(|id| !self.alive(id)) {
            return Err("Target lost");
        }
        let p = self.human;
        let sources: Vec<usize> = ids
            .iter()
            .map(|&id| id as usize)
            .filter(|&i| {
                self.owned(p, i)
                    && self.entities[i].kind.rallies()
                    && self.entities[i].progress >= 1.
            })
            .collect();
        if sources.is_empty() {
            return Err("Select a unit or completed training building");
        }
        let mut point = Waypoint {
            x,
            y,
            target: None,
            hostile: false,
            work: false,
            rally: true,
        };
        if let Some(id) = target {
            let b = &self.entities[id as usize];
            // Never track an enemy through the fog. Ground rallies remember
            // only the position that the player clicked, even on moving troops.
            point.x = b.x;
            point.y = b.y;
            if b.kind.resource()
                || matches!(b.kind, Post | Relic | Market)
                || b.p == p && b.kind == Farm
            {
                point.target = target;
                point.work = true;
            }
            for &i in &sources {
                let source = &self.entities[i];
                if source.kind == Market && source.id != id {
                    if !matches!(b.kind, Post | Market)
                        || b.p == p
                        || self.enemy(p, b)
                        || b.progress < 1.
                    {
                        return Err("Choose a trade post or completed allied market");
                    }
                    if source.dist2(b.x, b.y) < 36. {
                        return Err("Trading partners must be at least 6 tiles apart");
                    }
                }
            }
        }
        for i in sources {
            self.entities[i].rally = (target != Some(i as u32)).then_some(point);
        }
        Ok(())
    }

    pub(super) fn follow_rally(&mut self, source: usize, recruit: usize) {
        let Some(point) = self.entities[source].rally else {
            return;
        };
        let kind = self.entities[recruit].kind;
        let p = self.entities[recruit].p;
        if let Some(id) = point.target {
            if self.alive(id) {
                let t = &self.entities[id as usize];
                let task = match kind {
                    Trader
                        if matches!(t.kind, Post | Market)
                            && t.p != p
                            && !self.enemy(p, t)
                            && t.progress >= 1. =>
                    {
                        Some(Action::Trade(source as u32, id, false))
                    }
                    Worker if t.kind.resource() => Some(Action::Gather(id)),
                    Worker if t.kind == Farm && t.p == p && self.farm_free(id, recruit as u32) => {
                        Some(if t.progress < 1. || t.hp < t.max_hp {
                            Action::Build(id)
                        } else {
                            Action::Gather(id)
                        })
                    }
                    Monk if t.kind == Relic => Some(Action::Collect(id)),
                    _ => None,
                };
                if let Some(action) = task {
                    self.entities[recruit].assign(action);
                    return;
                }
            }
            // Do not send a new unarmed trader to a destroyed allied market.
            if kind == Trader {
                return;
            }
        }
        self.entities[recruit].assign(Action::Move(point.x, point.y, false));
    }

    // Observe only currently visible enemy positions when a queued attack
    // becomes active, using the same tile distances as the field renderer.
    fn in_sight(&self, p: usize, target: &Entity) -> bool {
        self.point_in_sight(p, target.x, target.y)
    }

    pub fn point_in_sight(&self, p: usize, x: f32, y: f32) -> bool {
        if p >= CLANS || !valid(x, y) {
            return false;
        }
        self.entities.iter().any(|e| {
            if e.p >= NEUTRAL
                || e.hp <= 0
                || e.sheltered
                || self.players[e.p].team != self.players[p].team
            {
                return false;
            }
            let r = e.sight_radius(self.players[e.p].age);
            let dx = e.x as i32 - x as i32;
            let dy = e.y as i32 - y as i32;
            dx * dx + dy * dy <= r * r
        })
    }

    pub(super) fn advance_orders(&mut self, i: usize) {
        let e = &self.entities[i];
        if e.sheltered || e.hp <= 0 {
            return;
        }
        // Renewable farming and repeated trading otherwise never terminate.
        // A follow-up releases the farmer, or waits until delivery for a trader.
        if let Action::Gather(id) = e.action {
            if self.entities[id as usize].kind == Farm {
                self.entities[i].assign(Action::Idle);
            }
        }
        if self.entities[i].action != Action::Idle {
            return;
        }
        let p = self.entities[i].p;
        while let Some(action) = self.entities[i].pending.pop_front() {
            let action = match action {
                Action::Attack(id)
                    if !self.alive(id) || !self.in_sight(p, &self.entities[id as usize]) =>
                {
                    continue
                }
                Action::Gather(id) if !self.alive(id) => continue,
                Action::Collect(id) if !self.alive(id) || self.entities[i].carrying => continue,
                Action::Deposit(id) if !self.alive(id) || !self.entities[i].carrying => continue,
                Action::Trade(a, b, _) if !self.alive(a) || !self.alive(b) => continue,
                Action::Shelter(id)
                    if !self.alive(id) || self.entities[id as usize].garrison >= 7 =>
                {
                    continue
                }
                // A wall's first section can be lost while the worker is en route.
                // Keep the Build action so work() can visit the remaining sections.
                Action::Build(id)
                    if !self.alive(id) && self.entities[id as usize].next_site.is_none() =>
                {
                    continue
                }
                other => other,
            };
            self.entities[i].assign(action);
            break;
        }
    }

    pub fn waypoints(&self, id: u32) -> Vec<Waypoint> {
        let Some(e) = self.entities.get(id as usize) else {
            return vec![];
        };
        if e.p != self.human || e.hp <= 0 || e.sheltered {
            return vec![];
        }
        if let Some(pt) = e.rally {
            return vec![pt];
        }
        let mut route = Vec::new();
        for &action in std::iter::once(&e.action).chain(&e.pending) {
            let target = match action {
                Action::Idle => continue,
                Action::Move(x, y, hostile) => {
                    route.push(Waypoint {
                        x,
                        y,
                        target: None,
                        hostile,
                        work: false,
                        rally: false,
                    });
                    continue;
                }
                Action::Attack(n)
                | Action::Gather(n)
                | Action::Build(n)
                | Action::Collect(n)
                | Action::Deposit(n)
                | Action::Shelter(n) => n,
                Action::Trade(home, away, back) => {
                    if back {
                        home
                    } else {
                        away
                    }
                }
            };
            let hostile = matches!(action, Action::Attack(_));
            let b = &self.entities[target as usize];
            if !self.alive(target) {
                continue;
            }
            route.push(Waypoint {
                x: b.x,
                y: b.y,
                target: Some(target),
                hostile,
                work: !hostile,
                rally: false,
            });
        }
        route
    }
}

impl Entity {
    pub(crate) fn sight_radius(&self, age: u8) -> i32 {
        match self.kind {
            Scout if self.p == 2 => 17,
            Scout => 14,
            Keep | Castle => 15,
            Tower => 11,
            Archer if self.p == 3 && age >= 2 => 10,
            Archer => 8,
            Siege if self.p == 0 && age >= 3 && self.variant.is_none() => 11,
            Siege => 10,
            _ => 7,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn game() -> Game {
        let mut g = Game::new(0, 3);
        for e in &mut g.entities {
            if e.p == NEUTRAL {
                e.hp = 0;
            }
        }
        let player = &mut g.players[0];
        player.food = 5000;
        player.wood = 5000;
        player.gold = 5000;
        player.age = 3;
        g
    }
    fn step(g: &mut Game, n: usize) {
        for _ in 0..n {
            g.step();
        }
    }

    #[test]
    fn clan_sight_changes_only_for_the_right_owner_and_age() {
        for (p, kind, age, radius) in [
            (0, Scout, 1, 14),
            (2, Scout, 1, 17),
            (3, Archer, 1, 8),
            (3, Archer, 2, 10),
            (4, Archer, 2, 8),
            (0, Siege, 2, 10),
            (0, Siege, 3, 11),
            (5, Siege, 3, 10),
        ] {
            let mut g = Game::new(p, 3);
            g.players[p].age = age;
            g.spawn(p, kind, 40.5, 40.5);
            let target = g.spawn((p + 3) % 6, Scout, 40.5 + radius as f32, 40.5);
            assert!(g.in_sight(p, &g.entities[target]));
            g.entities[target].x += 1.;
            assert!(!g.in_sight(p, &g.entities[target]));
        }
    }

    #[test]
    fn route_runs_in_order_and_stop_or_replacement_clears_every_leg() {
        let mut g = game();
        let i = g.spawn(0, Scout, 31., 31.);
        let ids = [i as u32];
        g.order(&ids, 34., 31., None, false).unwrap();
        g.order_with_shift(&ids, 34., 34., None, true, true)
            .unwrap();
        g.order_with_shift(&ids, 31., 34., None, false, true)
            .unwrap();
        let trail = g.waypoints(ids[0]);
        assert_eq!(trail.len(), 3);
        assert!(!trail[0].hostile && trail[1].hostile && !trail[2].hostile);
        step(&mut g, 7);
        assert_eq!(g.entities[i].action, Action::Move(34., 34., true));
        assert!(g.entities[i].dist2(34., 31.) < 1.);
        step(&mut g, 28);
        assert!(g.entities[i].dist2(31., 34.) < 0.25f32.powi(2));
        assert!(g.waypoints(ids[0]).is_empty());
        for _ in 0..4 {
            g.order_with_shift(&ids, 40., 25., None, true, true)
                .unwrap();
        }
        g.order_with_shift(&ids, 40., 30., None, false, false)
            .unwrap();
        assert_eq!(g.waypoints(ids[0]).len(), 1);
        g.order_with_shift(&ids, 50., 30., None, false, true)
            .unwrap();
        g.stop(&ids).unwrap();
        assert!(g.waypoints(ids[0]).is_empty());
    }

    #[test]
    fn queued_worker_spends_once_then_builds_then_mines_without_auto_gather() {
        let mut g = game();
        let i = g.spawn(0, Worker, 31., 31.);
        let ids = [i as u32];
        let berries = g.spawn(NEUTRAL, Food, 35.5, 31.5);
        let gold = g.spawn(NEUTRAL, Gold, 35.5, 34.5);
        assert!(g.entities[i].idle_worker());
        g.order(&ids, 33., 31., None, false).unwrap();
        g.build_with_shift(&ids, Mill, 35.5, 31.5, true).unwrap();
        let mill = g.entities.len() - 1;
        g.order_with_shift(&ids, 35.5, 34.5, Some(gold as u32), false, true)
            .unwrap();
        let before = g.players[0].gold;
        assert_eq!(g.waypoints(ids[0]).len(), 3);
        assert_eq!(g.entities[i].action, Action::Move(33., 31., false));
        assert!(!g.entities[i].idle_worker());
        step(&mut g, 150);
        assert_eq!(g.players[0].wood, 5000 - 50);
        assert_eq!(g.entities[mill].progress, 1.);
        assert_eq!(g.entities[berries].hp, Food.base_health(NEUTRAL, 1));
        assert_eq!(g.entities[i].gather_target(), Some(gold as u32));
        assert!(g.players[0].gold > before);
    }

    #[test]
    fn finite_node_then_explicit_job_before_other_trees() {
        let mut g = game();
        let i = g.spawn(0, Worker, 31., 31.);
        let first = g.spawn(NEUTRAL, Wood, 31.5, 31.5);
        g.entities[first].hp = 1;
        let other = g.spawn(NEUTRAL, Wood, 32., 32.);
        g.order(&[i as u32], 31.5, 31.5, Some(first as u32), false)
            .unwrap();
        g.order_with_shift(&[i as u32], 36., 36., None, false, true)
            .unwrap();
        step(&mut g, 65);
        assert_eq!(g.entities[other].hp, Wood.base_health(NEUTRAL, 1));
        assert!(g.entities[i].dist2(36., 36.) < 0.07);
        assert!(g.entities[i].idle_worker());
    }

    #[test]
    fn two_queued_farms_keep_their_reservations_until_the_next_plot() {
        let mut g = game();
        g.spawn(0, Mill, 32.5, 32.5);
        let i = g.spawn(0, Worker, 30., 30.);
        let ids = [i as u32];
        g.order(&ids, 31., 30., None, false).unwrap();
        g.build_with_shift(&ids, Farm, 32.5, 32.5, true).unwrap();
        let a = g.entities.len() - 1;
        g.build_with_shift(&ids, Farm, 32.5, 32.5, true).unwrap();
        let b = g.entities.len() - 1;
        assert!(g.farming(a as u32) && g.farming(b as u32));
        let other = g.spawn(0, Worker, 30., 32.);
        assert!(g
            .order(&[other as u32], 34.5, 30.5, Some(b as u32), false)
            .is_err());
        assert_eq!(g.entities[i].action, Action::Move(31., 30., false));
        step(&mut g, 200);
        assert_eq!(g.players[0].wood, 5000 - 2 * 65);
        assert_eq!((g.entities[a].progress, g.entities[b].progress), (1., 1.));
        assert!(!g.farming(a as u32));
        assert_eq!(g.entities[i].gather_target(), Some(b as u32));
        g.order_with_shift(&ids, 33., 28., None, false, true)
            .unwrap();
        step(&mut g, 40);
        assert!(!g.farming(b as u32));
        assert!(g.entities[i].idle_worker());
    }

    #[test]
    fn shift_farm_starts_immediately_for_a_gatherer_and_queues_per_worker() {
        let mut g = game();
        g.spawn(0, Mill, 32.5, 32.5);
        let tree = g.spawn(NEUTRAL, Wood, 27., 28.) as u32;
        let workers = [
            g.spawn(0, Worker, 30., 30.) as u32,
            g.spawn(0, Worker, 30., 33.) as u32,
        ];
        g.order(&workers, 27., 28., Some(tree), false).unwrap();
        for _ in 0..4 {
            g.build_with_shift(&workers, Farm, 32.5, 32.5, true)
                .unwrap();
        }
        for &id in &workers {
            assert!(matches!(g.entities[id as usize].action, Action::Build(_)));
            assert_eq!(g.waypoints(id).len(), 2);
        }
        step(&mut g, 230);
        assert_eq!(
            g.entities
                .iter()
                .filter(|e| e.kind == Farm && e.progress >= 1.)
                .count(),
            4
        );
        let id = workers[0];
        let first = g.entities[id as usize].gather_target().unwrap();
        assert!(g.farming(first));
        g.build_with_shift(&[id], Farm, 32.5, 32.5, true).unwrap();
        assert!(matches!(g.entities[id as usize].action, Action::Build(_)));
        assert!(!g.farming(first));
        step(&mut g, 130);
        assert_eq!(
            g.entities[id as usize].gather_target(),
            Some(g.entities.iter().rev().find(|e| e.kind == Farm).unwrap().id)
        );
        assert_eq!(g.players[0].wood, 5000 - 5 * 65);
    }

    #[test]
    fn shift_wall_completes_each_segment_before_moving_on() {
        let mut g = game();
        let i = g.spawn(0, Worker, 30., 30.);
        let ids = [i as u32];
        g.order(&ids, 32., 30., None, false).unwrap();
        g.wall_with_shift(&ids, Palisade, (32., 31.), (34., 31.), true)
            .unwrap();
        g.order_with_shift(&ids, 35., 29., None, false, true)
            .unwrap();
        assert_eq!(g.entities[i].action, Action::Move(32., 30., false));
        step(&mut g, 145);
        assert_eq!(
            g.entities
                .iter()
                .filter(|e| e.kind == Palisade && e.progress >= 1.)
                .count(),
            3
        );
        assert!(g.entities[i].dist2(35., 29.) < 0.07);
    }

    #[test]
    fn full_queue_rejects_construction_before_payment_and_group_orders_are_atomic() {
        let mut g = game();
        let a = g.spawn(0, Worker, 32., 33.) as u32;
        let b = g.spawn(0, Worker, 31., 32.) as u32;
        for _ in 0..=ORDER_LIMIT {
            g.order_with_shift(&[a], 39., 39., None, false, true)
                .unwrap();
        }
        let n = g.entities.len();
        assert!(g.build_with_shift(&[a], House, 33.5, 31.5, true).is_err());
        assert!(g.build_with_shift(&[a], Farm, 33.5, 31.5, true).is_err());
        assert!(g
            .wall_with_shift(&[a], Palisade, (32., 31.), (34., 31.), true)
            .is_err());
        assert!(g
            .order_with_shift(&[b, a], 39., 39., None, false, true)
            .is_err());
        assert!(g.entities[b as usize].idle_worker());
        assert_eq!(g.entities.len(), n);
        assert_eq!(g.players[0].wood, 5000);
        assert_eq!(g.waypoints(a).len(), ORDER_LIMIT + 1);
    }

    #[test]
    fn rally_sends_villagers_to_resource_and_recruits_to_the_recorded_point() {
        let mut g = game();
        let tc = g.players[0].keep as u32;
        let gold = g.spawn(NEUTRAL, Gold, 19., 19.) as u32;
        g.order_with_shift(&[tc], 19., 19., Some(gold), false, false)
            .unwrap();
        assert!(g.waypoints(tc)[0].rally);
        g.train(tc, Worker).unwrap();
        step(&mut g, 50);
        let worker = g
            .entities
            .iter()
            .rev()
            .find(|e| e.p == 0 && e.kind == Worker)
            .unwrap();
        assert_eq!(worker.gather_target(), Some(gold));
        g.order_with_shift(&[tc], 14., 14., Some(tc), false, false)
            .unwrap();
        assert!(g.waypoints(tc).is_empty());
        let b = g.spawn(0, Barracks, 30., 30.) as u32;
        let school = g.spawn(0, School, 33., 30.) as u32;
        g.entities[school as usize].auto_left = 2;
        g.order_with_shift(&[b, school], 32., 37., None, false, false)
            .unwrap();
        g.specialist(b, Variant::Guard).unwrap();
        step(&mut g, 76);
        let arrivals = g
            .entities
            .iter()
            .filter(|e| e.kind == Spear && e.p == 0)
            .collect::<Vec<_>>();
        assert_eq!(arrivals.len(), 2);
        assert!(arrivals.iter().any(|e| e.dist2(32., 37.) < 0.1));
        assert!(arrivals.iter().any(
            |e| e.variant == Some(Variant::Guard) && e.action == Action::Move(32., 37., false)
        ));
        g.stop(&[b, school]).unwrap();
        assert!(g.waypoints(b).is_empty() && g.waypoints(school).is_empty());
    }

    #[test]
    fn market_rallies_use_the_recruiting_market_and_never_send_traders_to_ruins() {
        let mut g = game();
        let market = g.spawn(0, Market, 30., 30.) as u32;
        let allied = g.spawn(0, Market, 30., 34.) as u32;
        let close = g.spawn(NEUTRAL, Post, 31., 33.) as u32;
        let post = g.spawn(NEUTRAL, Post, 39., 33.) as u32;
        let enemy = g.spawn(3, Market, 59., 60.) as u32;
        assert!(g
            .order_with_shift(&[market], 31., 33., Some(close), false, false)
            .is_err());
        assert!(g
            .order_with_shift(&[market], 59., 60., Some(enemy), false, false)
            .is_err());
        g.order_with_shift(&[market], 39., 33., Some(post), false, false)
            .unwrap();
        assert_eq!(g.waypoints(market)[0].target, Some(post));
        assert!(g.waypoints(allied).is_empty());
        g.train(market, Trader).unwrap();
        step(&mut g, 90);
        let trader = g
            .entities
            .iter()
            .find(|u| u.p == 0 && u.kind == Trader)
            .unwrap();
        assert_eq!(trader.action, Action::Trade(market, post, false));
        g.train(market, Trader).unwrap();
        g.entities[post as usize].hp = 0;
        step(&mut g, 90);
        assert!(g
            .entities
            .iter()
            .filter(|u| u.p == 0 && u.kind == Trader)
            .all(|u| u.action == Action::Idle));
    }

    #[test]
    fn lost_visibility_skips_enemy_order_and_keeps_the_next_waypoint() {
        let mut g = game();
        let unit = g.spawn(0, Scout, 30., 30.) as u32;
        let target = g.spawn(3, Worker, 33., 32.) as u32;
        g.order(&[unit], 32., 30., None, false).unwrap();
        g.order_with_shift(&[unit], 33., 32., Some(target), false, true)
            .unwrap();
        g.order_with_shift(&[unit], 32., 36., None, false, true)
            .unwrap();
        assert!(g.waypoints(unit)[1].hostile);
        g.entities[target as usize].x = 67.;
        step(&mut g, 9);
        assert_eq!(
            g.entities[unit as usize].action,
            Action::Move(32., 36., false)
        );
        assert!(g.waypoints(target).is_empty());
    }
}
