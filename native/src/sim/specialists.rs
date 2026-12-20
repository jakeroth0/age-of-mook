// Each specialist has its own costs and attack profile while sharing the
// base role's control groups, production building, upgrades and dev sliders.
use super::*;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Variant {
    Guard,
    Crossbow,
    Ram,
}
impl Variant {
    pub fn base(self) -> Kind {
        match self {
            Self::Guard => Spear,
            Self::Crossbow => Archer,
            Self::Ram => Siege,
        }
    }
    pub fn min_age(self) -> u8 {
        match self {
            Self::Crossbow => 3,
            _ => 2,
        }
    }
    pub fn name(self) -> &'static str {
        match self {
            Self::Guard => "Guard",
            Self::Crossbow => "Crossbow",
            Self::Ram => "Ram",
        }
    }
    pub fn cost(self, p: usize) -> [i32; 3] {
        let normal = match self {
            Self::Guard => [75, 0, 35],
            Self::Crossbow => [60, 0, 30],
            Self::Ram => [0, 140, 30],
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
        }
    }
    pub(super) fn health(self) -> i32 {
        match self {
            Self::Guard => 140,
            Self::Crossbow => 70,
            Self::Ram => 320,
        }
    }
    pub(super) fn site(self) -> Kind {
        match self {
            Self::Guard => Barracks,
            Self::Crossbow => Range,
            Self::Ram => Workshop,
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
