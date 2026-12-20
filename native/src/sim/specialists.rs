// Each specialist has its own costs and attack profile while sharing the
// base role's control groups, production building, upgrades and dev sliders.
use super::*;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Variant {
    Guard,
    Crossbow,
    Ram,
    Behemoth,
}
impl Variant {
    pub fn base(self) -> Kind {
        match self {
            Self::Guard => Spear,
            Self::Crossbow => Archer,
            Self::Ram | Self::Behemoth => Siege,
        }
    }
    pub fn min_age(self) -> u8 {
        match self {
            Self::Crossbow | Self::Behemoth => 3,
            _ => 2,
        }
    }
    pub fn name(self) -> &'static str {
        match self {
            Self::Guard => "Guard",
            Self::Crossbow => "Crossbow",
            Self::Ram => "Ram",
            Self::Behemoth => "Quakehorn",
        }
    }
    pub fn cost(self, p: usize) -> [i32; 3] {
        let normal = match self {
            Self::Guard => [75, 0, 35],
            Self::Crossbow => [60, 0, 30],
            Self::Ram => [0, 140, 30],
            Self::Behemoth => [300, 0, 200],
        };
        if p == 3 {
            normal.map(|n| (n * 85 + 50) / 100)
        } else {
            normal
        }
    }
    pub fn ticks(self) -> u32 {
        match self {
            Self::Guard => 75,
            Self::Crossbow => 85,
            Self::Ram => 110,
            Self::Behemoth => 400,
        }
    }
    pub(super) fn health(self) -> i32 {
        match self {
            Self::Guard => 140,
            Self::Crossbow => 70,
            Self::Ram => 320,
            Self::Behemoth => 500,
        }
    }
    pub(super) fn site(self) -> Kind {
        match self {
            Self::Guard => Barracks,
            Self::Crossbow => Range,
            Self::Ram | Self::Behemoth => Workshop,
        }
    }
    pub(super) fn resistance(self, weapon: Kind) -> i32 {
        match self {
            Self::Guard => 3,
            Self::Ram if matches!(weapon, Archer | Siege | Tower | Castle | Keep) => 6,
            _ => 0,
        }
    }
}
impl Game {
    // Check every live workshop, including jobs waiting behind other units.
    // A cancellation, destruction or death immediately releases the slot.
    pub fn has_behemoth(&self, p: usize) -> bool {
        self.entities.iter().any(|e| {
            e.p == p
                && e.hp > 0
                && (e.variant == Some(Variant::Behemoth)
                    || e.queue.iter().any(|j| j.variant == Some(Variant::Behemoth)))
        })
    }
    pub fn specialist(&mut self, id: u32, v: Variant) -> Outcome {
        self.specialist_for(self.human, id, v)
    }
    pub(super) fn specialist_for(&mut self, p: usize, id: u32, v: Variant) -> Outcome {
        let n = id as usize;
        if !self.owned(p, n) || self.entities[n].kind != v.site() || self.entities[n].progress < 1.
        {
            return Err("Select a completed training building for that unit");
        }
        let player = &self.players[p];
        if v == Variant::Behemoth {
            if p != 5 {
                return Err("Only Josh can train Quakehorn");
            }
            if self.has_behemoth(p) {
                return Err("Quakehorn is already deployed or training");
            }
        }
        if player.age < v.min_age() {
            return Err(if v.min_age() == 3 {
                "Requires Age III"
            } else {
                "Requires Age II"
            });
        }
        if player.pop + player.reserved >= player.cap {
            return Err("Population full");
        }
        let total = scale(v.ticks(), self.tuning[5], self.units[v.base() as usize][4]);
        self.enqueue(p, n, v.base(), total, v.cost(p))?;
        self.entities[n].queue.last_mut().unwrap().variant = Some(v);
        self.players[p].reserved += 1;
        Ok(())
    }
    pub(crate) fn spawn_specialist(&mut self, p: usize, v: Variant, x: f32, y: f32) -> usize {
        let n = self.spawn(p, v.base(), x, y);
        let hp = scale(
            v.health() as u32,
            self.tuning[2],
            self.units[v.base() as usize][2],
        ) as i32;
        let e = &mut self.entities[n];
        e.hp = hp;
        e.max_hp = hp;
        e.variant = Some(v);
        n
    }
}

#[cfg(test)]
mod behemoth_tests {
    use super::*;
    use Variant::{Behemoth, Crossbow};

    fn arena() -> Game {
        let mut g = Game::new(5, 3);
        for p in [5, 2] {
            g.players[p].age = 3;
            g.players[p].food = 2000;
            g.players[p].gold = 2000;
        }
        g
    }
    fn attack(g: &mut Game, source: usize, target: usize) {
        let t = &g.entities[target];
        g.order_for(
            g.entities[source].p,
            &[source as u32],
            t.x,
            t.y,
            Some(t.id),
            false,
        )
        .unwrap();
    }

    #[test]
    fn only_one_living_or_queued_even_across_workshops() {
        let mut g = arena();
        let a = g.spawn(5, Workshop, 26., 36.) as u32;
        let b = g.spawn(5, Workshop, 31., 36.) as u32;
        let foe = g.spawn(2, Workshop, 61., 36.) as u32;
        assert!(g.specialist_for(2, foe, Behemoth).is_err());
        g.players[5].age = 2;
        assert!(g.specialist(a, Behemoth).is_err());
        g.players[5].age = 3;
        g.players[5].cap = g.players[5].pop;
        assert!(g.specialist(a, Behemoth).is_err());
        g.players[5].cap = 14;
        g.specialist(a, Behemoth).unwrap();
        assert!(g.specialist(b, Behemoth).is_err());
        let funds = |g: &Game| {
            let p = &g.players[5];
            (p.food, p.gold, p.reserved)
        };
        assert_eq!(funds(&g), (1700, 1800, 1));
        g.cancel(a).unwrap();
        assert_eq!(funds(&g), (2000, 2000, 0));
        g.train(a, Siege).unwrap();
        g.specialist(a, Behemoth).unwrap();
        assert!(g.specialist(b, Behemoth).is_err());
        g.hurt(a as usize, 1000);
        assert_eq!(g.players[5].reserved, 0);
        g.specialist(b, Behemoth).unwrap();
        for _ in 0..399 {
            g.produce(b as usize);
        }
        assert_eq!(g.entities[b as usize].queue[0].left, 1);
        g.produce(b as usize);
        let unit = g.entities.len() - 1;
        let beast = &g.entities[unit];
        assert_eq!(
            (beast.variant, beast.hp, beast.sight_radius(3)),
            (Some(Behemoth), 500, 10)
        );
        assert_eq!((g.players[5].pop, g.players[5].reserved), (7, 0));
        assert!(g.specialist(b, Behemoth).is_err());
        let mut modifiers = g.units;
        modifiers[Siege as usize][2] = 150;
        g.set_units(modifiers);
        assert_eq!(g.entities[unit].hp, 750);
        g.hurt(unit, 1000);
        g.specialist(b, Behemoth).unwrap();
    }

    #[test]
    fn bot_requires_an_escort_and_pays_for_the_full_job() {
        for (troops, gold, can_train) in [(9, 200, false), (10, 199, false), (10, 200, true)] {
            let mut g = arena();
            g.players[5].gold = gold;
            g.players[5].cap = 30;
            let workshop = g.spawn(5, Workshop, 25., 65.);
            for i in 0..troops {
                g.spawn(5, Spear, 20. + i as f32, 60.);
            }
            g.think(5);
            assert_eq!(g.has_behemoth(5), can_train);
            if can_train {
                let job = &g.entities[workshop].queue[0];
                assert_eq!((job.paid, job.total), ([300, 0, 200], 400));
                assert_eq!(g.players[5].gold, 0);
            }
        }
    }

    #[test]
    fn faultfire_hits_only_the_four_nearest_other_enemies_then_reloads() {
        let mut g = arena();
        let beast = g.spawn_specialist(5, Behemoth, 35., 40.);
        let target = g.spawn(2, Rider, 40., 40.);
        let friend = g.spawn(5, Worker, 39.5, 40.);
        let others = [1.9, 0.5, -0.5, 1., -1., 2.2].map(|dy| g.spawn(2, Worker, 40., 40. + dy));
        attack(&mut g, beast, target);
        g.step();
        assert_eq!(g.entities[beast].delay, 40);
        assert_eq!(g.entities[target].hp, 132 - 65);
        assert_eq!(g.entities[friend].hp, 45);
        assert_eq!(others.map(|i| g.entities[i].hp), [45, 12, 12, 12, 12, 45]);
        assert_eq!(g.strikes[0].variant, Some(Behemoth));
        assert_eq!(g.players[5].deeds, 0);
        g.players[5].bonuses.siege = 8;
        for _ in 0..39 {
            g.step();
        }
        assert_eq!(g.entities[target].hp, 67);
        g.step();
        assert_eq!(g.entities[target].hp, 0);
    }

    #[test]
    fn equal_budget_catapults_outdamage_quakehorn_but_have_less_health() {
        let volley = |beast| {
            let mut g = arena();
            let target = g.spawn(2, Workshop, 40., 40.);
            let mut health = 0;
            let mut price = 0;
            for i in 0..if beast { 1 } else { 3 } {
                let unit = if beast {
                    price += Behemoth.cost(5).iter().sum::<i32>();
                    g.spawn_specialist(5, Behemoth, 35., 40.)
                } else {
                    price += player_cost(5, Siege).iter().sum::<i32>();
                    g.spawn(5, Siege, 35., 39. + i as f32)
                };
                health += g.entities[unit].hp;
                attack(&mut g, unit, target);
            }
            g.step();
            (
                price,
                health,
                g.entities[target].max_hp - g.entities[target].hp,
            )
        };
        assert_eq!(volley(true), (500, 500, 130));
        assert_eq!(volley(false), (480, 384, 447));
    }

    #[test]
    fn quakehorn_beats_three_grouped_catapults_at_close_range() {
        let mut g = arena();
        let beast = g.spawn_specialist(5, Behemoth, 35., 40.);
        let engines = [0., -1.5, 1.5].map(|dy| {
            let u = g.spawn(2, Siege, 40., 40. + dy);
            attack(&mut g, u, beast);
            u
        });
        attack(&mut g, beast, engines[0]);
        for _ in 0..150 {
            g.step();
            if engines.iter().all(|&i| g.entities[i].hp == 0) {
                break;
            }
        }
        assert_eq!(engines.map(|i| g.entities[i].hp), [0; 3]);
        assert_eq!(g.entities[beast].hp, 113);
    }

    #[test]
    fn cheaper_counter_squads_win_under_return_fire() {
        for mounted in [true, false] {
            let mut g = arena();
            let beast = g.spawn_specialist(5, Behemoth, 35., 40.);
            let army = [0., -1., 1., -2., 2.].map(|dy| {
                let u = if mounted {
                    g.spawn(2, Rider, 40., 40. + dy)
                } else {
                    g.spawn_specialist(2, Crossbow, 40., 40. + dy)
                };
                attack(&mut g, u, beast);
                u
            });
            attack(&mut g, beast, army[0]);
            for _ in 0..80 {
                g.step();
                if g.entities[beast].hp == 0 {
                    break;
                }
            }
            let survivors = army.iter().filter(|&&i| g.entities[i].hp > 0).count();
            println!("mounted={mounted} ticks={} survivors={survivors}", g.tick);
            assert_eq!(g.entities[beast].hp, 0);
            assert!(survivors >= 3);
        }
    }
}
