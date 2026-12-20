// Fixed-step native skirmish. Stable IDs are slots in entities. Dead slots
// are never reused, so an order can't silently retarget a later recruit.
#[path = "sim/ai.rs"]
mod ai;
#[path = "sim/combat.rs"]
mod combat;
#[path = "sim/economy.rs"]
mod economy;
#[path = "sim/farms.rs"]
mod farms;
#[path = "sim/frontier.rs"]
mod frontier;
#[path = "sim/objectives.rs"]
mod objectives;
#[path = "sim/orders.rs"]
mod orders;
pub use orders::Waypoint;
#[path = "sim/research.rs"]
mod research;
#[path = "sim/specialists.rs"]
mod specialists;
#[path = "sim/spells.rs"]
mod spells;
pub use frontier::wall_tiles;
pub use objectives::HOLD_TICKS;
pub use specialists::Variant;
pub use spells::{Book, SpellCast};
#[cfg(test)]
#[path = "sim/tests.rs"]
mod tests;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[repr(usize)]
pub enum Kind {
    Worker,
    Scout,
    Spear,
    Archer,
    Rider,
    Siege,
    Monk,
    Trader,
    Keep,
    House,
    Barracks,
    Range,
    Stable,
    Workshop,
    Tower,
    School,
    Market,
    Monastery,
    Mill,
    Lumber,
    Mine,
    Food,
    Wood,
    Gold,
    Post,
    Relic,
    // New kinds are appended to retain the original sprite atlas indexes.
    Farm,
    Stone,
    Deer,
    Palisade,
    Gate,
    Wall,
    StoneGate,
    Castle,
    Blacksmith,
    University,
    Monument,
}
use self::Kind::*;
use crate::deeds::Event;

// Clan IDs remain stable across menus, research, deeds and the battlefield.
// Davis occupies Heron's seat when selected, keeping the same six spawn sites.
const CLANS: usize = crate::paths::PATHS.len();
pub(crate) const NEUTRAL: usize = CLANS;
const SEATS: usize = 6;
const DAVIS: usize = 6;
fn seat(p: usize) -> usize {
    if p == DAVIS {
        0
    } else {
        p
    }
}
const HZ: f32 = 10.;
const GROUPS: usize = 20;
const BOUNDS: f32 = 80.;
const LIMIT: usize = 200;
type Outcome = Result<(), &'static str>;

#[derive(Clone, Copy, Debug, PartialEq)]
enum Action {
    Idle,
    Move(f32, f32, bool),
    Attack(u32),
    Gather(u32),
    Shelter(u32),
    Build(u32),
    Collect(u32),
    Deposit(u32),
    Trade(u32, u32, bool),
}

#[derive(Clone, Debug)]
pub struct Entity {
    pub id: u32,
    pub kind: Kind,
    pub variant: Option<Variant>,
    pub p: usize,
    pub x: f32,
    pub y: f32,
    pub hp: i32,
    pub max_hp: i32,
    pub progress: f32,
    pub moving: bool,
    pub hit: u32,
    pub flip: bool,
    pub stun: u32,
    pub carrying: bool,
    pub sheltered: bool,
    pub garrison: usize,
    pub hunted: bool,
    return_to: Option<Action>,
    next_site: Option<u32>,
    hunt_ticks: u32,
    pub queue: Vec<Job>,
    pub upgraded: bool,
    pub auto: Kind,
    pub paused: bool,
    pub auto_left: u32,
    auto_bonus: u32,
    action: Action,
    pending: std::collections::VecDeque<Action>,
    rally: Option<Waypoint>,
    foe: Option<u32>,
    delay: u32,
    haste: u32,
    pub trail_until: u32,
    pub shield: i32,
    pub shield_until: u32,
    site: Option<u32>,
    pub(crate) stored: usize,
    build_ticks: u32,
    completed_tick: u32,
}
#[derive(Clone, Debug)]
pub struct Job {
    pub kind: Kind,
    pub variant: Option<Variant>,
    pub left: u32,
    pub total: u32,
    pub tech: Option<usize>,
    pub choice: Option<usize>,
    paid: [i32; 3],
    bonus: u32,
}
#[derive(Clone, Debug)]
pub struct Player {
    pub food: i32,
    pub wood: i32,
    pub gold: i32,
    pub stone: i32,
    pub choices: [Option<usize>; 3],
    pub researched: Vec<bool>,
    bonuses: research::Benefits,
    pub pop: usize,
    pub cap: usize,
    pub age: u8,
    age_ii_tick: u32,
    // Match-local memories. Never consulted for balance or victory.
    pub deeds: u8,
    pub cooldown: u32,
    pub book: Book,
    pub dead: bool,
    pub team: usize,
    pub relics: usize,
    pub reserved: usize,
    bank: [u32; 4],
    keep: usize,
    bonus: u32,
}

// Cosmetic snapshots never participate in targeting or damage calculation.
// A round can finish its trajectory after its shooter dies or changes orders.
#[derive(Clone, Copy, Debug)]
pub(crate) struct Strike {
    pub tick: u32,
    pub shooter: u32,
    pub player: usize,
    pub weapon: Kind,
    pub variant: Option<Variant>,
    pub victim: Kind,
    pub from: (f32, f32),
    pub to: (f32, f32),
    pub charged: bool,
    pub lethal: bool,
    pub catapult: bool,
}
#[derive(Clone, Copy, Debug)]
pub(crate) struct PowerCast {
    pub tick: u32,
    pub at: (f32, f32),
    pub radius: f32,
}
const MAX_STRIKES: usize = 2048;
const FX_TICKS: u32 = 15;

pub struct Game {
    pub(crate) strikes: std::collections::VecDeque<Strike>,
    pub(crate) casts: [Option<PowerCast>; CLANS],
    pub spell_fx: [Option<SpellCast>; CLANS],
    pub tick: u32,
    pub players: Vec<Player>,
    pub entities: Vec<Entity>,
    pub winner: Option<usize>,
    pub victory: Option<Kind>,
    pub objectives: bool,
    relic_ticks: [u32; CLANS],
    monument_ticks: [u32; CLANS],
    pub tuning: [u16; 8],
    // Rows follow Kind::Worker through Kind::Trader. Columns are movement,
    // attack damage, health, attack interval, and paid training duration.
    pub units: [[u16; 5]; 8],
    human: usize,
    grid: Vec<Vec<usize>>,
    buildings: Vec<usize>,
    barriers: frontier::Barriers,
}

impl Kind {
    pub fn unit(self) -> bool {
        (self as usize) < Keep as usize
    }
    pub fn structure(self) -> bool {
        !self.unit() && (self as usize) < Food as usize
            || matches!(
                self,
                Farm | Palisade
                    | Gate
                    | Wall
                    | StoneGate
                    | Castle
                    | Blacksmith
                    | University
                    | Monument
            )
    }
    pub fn min_age(self) -> u8 {
        match self {
            Market | Monastery | Workshop | Blacksmith | Wall | StoneGate | Siege | Trader
            | Monk => 2,
            Castle => 3,
            University | Monument => 4,
            _ => 1,
        }
    }
    pub(crate) fn barrier(self) -> bool {
        matches!(self, Palisade | Gate | Wall | StoneGate)
    }
    pub(crate) fn resource(self) -> bool {
        matches!(self, Food | Wood | Gold | Deer | Stone)
    }
    pub(crate) fn radius(self) -> f32 {
        match self {
            Worker | Spear | Archer | Monk => 0.3,
            Scout | Rider | Trader => 0.4,
            Siege => 0.6,
            House | Tower | Mill | Lumber | Mine => 0.65,
            Farm => 1.,
            Palisade | Gate | Wall | StoneGate => 0.49,
            _ if self.structure() => 1.5,
            Post => 0.85,
            _ => 0.55,
        }
    }
    pub(crate) fn material(self) -> Option<Kind> {
        match self {
            Mill => Some(Food),
            Lumber => Some(Wood),
            Mine => Some(Gold),
            _ => None,
        }
    }
    pub(crate) fn harvest(self) -> Kind {
        match self {
            Deer | Farm => Food,
            Stone => Gold,
            _ => self,
        }
    }
    fn ticks(self) -> u32 {
        match self {
            Worker => 50,
            Scout => 70,
            Spear => 55,
            Archer => 60,
            Rider => 75,
            Siege => 120,
            Monk => 80,
            Trader => 90,
            House => 55,
            Barracks | Range | Stable => 90,
            Workshop | Market => 100,
            Tower => 95,
            School => 120,
            Monastery => 110,
            Mill | Lumber | Mine | Farm => 65,
            Palisade => 20,
            Gate => 35,
            Wall => 30,
            StoneGate => 50,
            Castle => 220,
            Blacksmith => 90,
            University => 150,
            Monument => 300,
            _ => 0,
        }
    }
    pub(crate) fn school_ticks(self) -> u32 {
        match self {
            Archer => 500,
            Rider => 650,
            Siege => 950,
            _ => 450,
        }
    }
    fn base_health(self, p: usize, age: u8) -> i32 {
        match self {
            Worker => 45,
            Scout => 85,
            Spear => 92,
            Archer => 60,
            Rider if p == 1 || p == 3 && age >= 2 => 152,
            Rider if p == 5 => 114,
            Rider => 132,
            Siege if p == 5 => 128,
            Siege => 108,
            Monk | Trader => 65,
            Keep => 1550,
            House => 340,
            Barracks | Stable => 710,
            Range | Market => 650,
            Workshop => 670,
            Tower => 580,
            School => 680,
            Monastery => 725,
            Mill | Lumber | Mine => 380,
            Food => 900,
            Wood => 260,
            Gold => 1300,
            Post | Relic => 1,
            Stone => 1200,
            Deer => 350,
            Farm => 320,
            Palisade => 210,
            Gate => 240,
            Wall => 600,
            StoneGate => 660,
            Castle => 1650,
            Blacksmith => 730,
            University => 910,
            Monument => 2200,
        }
    }
}

pub fn cost(kind: Kind) -> [i32; 3] {
    match kind {
        Worker => [40, 0, 0],
        Scout => [55, 0, 0],
        Spear => [45, 15, 0],
        Archer => [35, 30, 0],
        Rider => [65, 0, 25],
        Siege => [0, 95, 65],
        Monk => [0, 0, 50],
        Trader => [30, 60, 0],
        House => [0, 55, 0],
        Barracks | Range | Stable => [0, 120, 0],
        Workshop => [0, 125, 35],
        Tower => [0, 95, 40],
        School => [0, 150, 50],
        Market => [0, 100, 0],
        Monastery => [0, 140, 0],
        Mill | Lumber | Mine => [0, 50, 0],
        Farm => [0, 65, 0],
        Palisade => [0, 8, 0],
        Gate => [0, 25, 0],
        Castle => [0, 80, 0],
        Blacksmith => [0, 125, 0],
        University => [0, 200, 100],
        Monument => [0, 350, 300],
        _ => [0, 0, 0],
    }
}
pub fn stone_cost(kind: Kind) -> i32 {
    match kind {
        Wall => 12,
        StoneGate => 32,
        Castle => 200,
        Monument => 250,
        _ => 0,
    }
}
pub fn age_cost(current_age: u8) -> [i32; 3] {
    match current_age {
        1 => [200, 0, 120],
        2 => [400, 0, 250],
        3 => [700, 0, 450],
        _ => [0; 3],
    }
}
pub fn player_cost(p: usize, kind: Kind) -> [i32; 3] {
    match (p, kind) {
        (1, Mill | Lumber | Mine) => [0, 40, 0],
        (3, Mill) => [0, 35, 0],
        (3, k) if k.unit() => cost(k).map(|n| (n * 85 + 50) / 100),
        _ => cost(kind),
    }
}
fn sqdist(x: f32, y: f32, a: f32, b: f32) -> f32 {
    (x - a) * (x - a) + (y - b) * (y - b)
}
fn valid(x: f32, y: f32) -> bool {
    (0.0..BOUNDS).contains(&x) && (0.0..BOUNDS).contains(&y)
}
// Multiply base, global, and per-unit factors before rounding once.
fn scale(n: u32, pct: u16, unit: u16) -> u32 {
    ((n * pct as u32 * unit as u32 + 5000) / 10000).max(1)
}

impl Game {
    pub fn new(human: usize, mode: usize) -> Self {
        let human = if human < CLANS { human } else { 0 };
        let benched = if human == DAVIS { 0 } else { DAVIS };
        let rival = (seat(human) + SEATS / 2) % SEATS;
        let players = (0..CLANS)
            .map(|p| Player {
                food: 160,
                wood: 210,
                gold: 80,
                stone: 0,
                choices: [None; 3],
                researched: vec![false; crate::paths::RESEARCH.len()],
                bonuses: Default::default(),
                pop: 0,
                cap: 14,
                age: 1,
                age_ii_tick: 0,
                deeds: 0,
                cooldown: 0,
                book: Book::default(),
                dead: p == benched || (mode == 3 && p != human && p != rival),
                team: match mode {
                    1 => seat(p) / 3,
                    2 => seat(p) / 2,
                    _ => p,
                },
                relics: 0,
                reserved: 0,
                bank: [0; 4],
                keep: 0,
                bonus: 0,
            })
            .collect();
        let mut game = Self {
            strikes: std::collections::VecDeque::with_capacity(64),
            casts: [None; CLANS],
            spell_fx: [None; CLANS],
            tick: 0,
            players,
            entities: Vec::with_capacity(1024),
            winner: None,
            victory: None,
            objectives: false,
            relic_ticks: [0; CLANS],
            monument_ticks: [0; CLANS],
            tuning: [100; 8],
            units: [[100; 5]; 8],
            human,
            grid: vec![Vec::new(); GROUPS * GROUPS],
            buildings: Vec::new(),
            barriers: frontier::Barriers::new(),
        };
        let starts: [(f32, f32); SEATS] = [
            (12.5, 12.5),
            (39.5, 12.5),
            (67.5, 12.5),
            (67.5, 67.5),
            (39.5, 67.5),
            (12.5, 67.5),
        ];
        for (slot, (x, y)) in starts.into_iter().enumerate() {
            let p = if slot == 0 && human == DAVIS {
                DAVIS
            } else {
                slot
            };
            if game.players[p].dead {
                continue;
            }
            let (x, y) = if mode != 3 {
                (x, y)
            } else if p == human {
                (14.5, 14.5)
            } else {
                (65.5, 65.5)
            };
            game.town(p, x, y);
        }
        for (x, y) in [(40., 40.), (23., 29.), (57., 29.), (23., 51.), (57., 51.)] {
            game.spawn(NEUTRAL, Relic, x, y);
        }
        for (x, y) in [(4., 40.), (76., 40.), (26., 76.)] {
            game.spawn(NEUTRAL, Post, x, y);
        }
        // Shared groves and outlying mines give expanding settlements a reason
        // to contest the center. The sequence is reproducible on every launch.
        let mut seed = 187u32;
        let mut point = || {
            seed = seed.wrapping_mul(1664525).wrapping_add(1013904223);
            (seed % 74 + 3) as f32 + 0.5
        };
        for (kind, count) in [(Wood, 35), (Food, 16), (Gold, 14), (Stone, 7), (Deer, 6)] {
            for _ in 0..count {
                let (x, y) = (point(), point());
                if game
                    .buildings
                    .iter()
                    .any(|&n| game.entities[n].dist2(x, y) < 121.)
                {
                    continue;
                }
                for (dx, dy) in [(0., 0.), (1., 0.), (0., 1.), (-1., 1.)] {
                    let (a, b) = (x + dx, y + dy);
                    if game.entities.iter().all(|e| e.dist2(a, b) >= 1.) {
                        game.spawn(NEUTRAL, kind, a, b);
                    }
                }
            }
        }
        game
    }
    fn town(&mut self, p: usize, x: f32, y: f32) {
        let d = if y < 40. { 1. } else { -1. };
        let id = self.spawn(p, Keep, x, y);
        self.players[p].keep = id;
        let food = self.spawn(NEUTRAL, Food, x - 5. * d, y + 2. * d);
        self.spawn(NEUTRAL, Food, x - 6. * d, y + d);
        self.spawn(NEUTRAL, Food, x - 5. * d, y);
        let gold = self.spawn(NEUTRAL, Gold, x + 5. * d, y + 3. * d);
        self.spawn(NEUTRAL, Gold, x + 6. * d, y + 4. * d);
        let wood = self.entities.len();
        for i in 0..12 {
            self.spawn(
                NEUTRAL,
                Wood,
                x + (i % 6) as f32 * d,
                y - (5 + i / 6) as f32 * d,
            );
        }
        for (dx, dy, node) in [
            (-3., 2., food),
            (-3., 1., food),
            (2., -3., wood + 2),
            (3., 2., gold),
            (0., 3., 0),
        ] {
            let w = self.spawn(p, Worker, x + dx * d, y + dy * d);
            if node != 0 {
                self.entities[w].action = Action::Gather(node as u32);
            }
        }
        self.spawn(p, Scout, x - 2. * d, y + 4. * d);
        self.spawn(NEUTRAL, Stone, x - 8. * d, y - 3. * d);
        for (dx, dy) in [(7., -4.), (8., -3.), (6., -6.)] {
            self.spawn(NEUTRAL, Deer, x + dx * d, y + dy * d);
        }
    }
    pub(crate) fn spawn(&mut self, p: usize, kind: Kind, x: f32, y: f32) -> usize {
        let n = self.entities.len();
        let age = self.players.get(p).map_or(1, |p| p.age);
        let mut hp = kind.base_health(p, age);
        if kind.unit() {
            hp = scale(hp as u32, self.tuning[2], self.units[kind as usize][2]) as i32;
            self.players[p].pop += 1;
        }
        if kind.structure() {
            self.buildings.push(n);
        }
        if kind.barrier() {
            self.barriers.place(x, y, self.players[p].team, kind);
        }
        self.entities.push(Entity {
            id: n as u32,
            kind,
            variant: None,
            p,
            x,
            y,
            hp,
            max_hp: hp,
            progress: 1.,
            moving: false,
            hit: 0,
            flip: false,
            stun: 0,
            carrying: false,
            sheltered: false,
            garrison: 0,
            hunted: false,
            return_to: None,
            next_site: None,
            hunt_ticks: 0,
            queue: Vec::new(),
            upgraded: false,
            auto: Spear,
            paused: false,
            auto_left: Spear.school_ticks(),
            auto_bonus: 0,
            action: Action::Idle,
            pending: std::collections::VecDeque::new(),
            rally: None,
            foe: None,
            delay: 0,
            haste: 0,
            trail_until: 0,
            shield: 0,
            shield_until: 0,
            site: None,
            stored: 0,
            build_ticks: 0,
            completed_tick: self.tick,
        });
        n
    }
    pub fn set_tuning(&mut self, mut values: [u16; 8]) {
        for (i, v) in values.iter_mut().enumerate() {
            *v = (*v).clamp(if i >= 6 { 0 } else { 25 }, 250);
        }
        self.apply_modifiers(values, self.units);
    }
    pub fn set_units(&mut self, units: [[u16; 5]; 8]) {
        let units = units.map(|row| row.map(|v| v.clamp(25, 250)));
        self.apply_modifiers(self.tuning, units);
    }
    fn apply_modifiers(&mut self, values: [u16; 8], units: [[u16; 5]; 8]) {
        if values == self.tuning && units == self.units {
            return;
        }
        for e in self
            .entities
            .iter_mut()
            .filter(|e| e.hp > 0 && e.p < NEUTRAL)
        {
            if e.kind.unit() {
                let row = e.kind as usize;
                let hp = scale(
                    e.variant.map_or_else(
                        || e.kind.base_health(e.p, self.players[e.p].age),
                        Variant::health,
                    ) as u32,
                    values[2],
                    units[row][2],
                ) as i32;
                e.hp = ((e.hp * hp + e.max_hp / 2) / e.max_hp).max(1);
                e.max_hp = hp;
                if e.delay != 0 {
                    let old = self.tuning[3] as u32 * self.units[row][3] as u32;
                    let new = values[3] as u32 * units[row][3] as u32;
                    e.delay = ((e.delay * new + old / 2) / old).max(1);
                }
            }
            for q in &mut e.queue {
                if !q.kind.unit() {
                    continue;
                }
                let total = scale(
                    q.variant.map_or(q.kind.ticks(), Variant::ticks),
                    values[5],
                    units[q.kind as usize][4],
                );
                if q.left > 0 {
                    q.left = ((q.left * total + q.total / 2) / q.total).max(1);
                }
                q.total = total;
            }
        }
        self.tuning = values;
        self.units = units;
    }
    fn owned(&self, p: usize, n: usize) -> bool {
        self.winner.is_none()
            && self.players.get(p).is_some_and(|owner| !owner.dead)
            && self
                .entities
                .get(n)
                .is_some_and(|e| e.hp > 0 && !e.sheltered && e.p == p)
    }
    fn enemy(&self, p: usize, e: &Entity) -> bool {
        p < CLANS
            && e.p < NEUTRAL
            && e.hp > 0
            && !e.sheltered
            && self.players[e.p].team != self.players[p].team
    }
    fn alive(&self, id: u32) -> bool {
        self.entities
            .get(id as usize)
            .is_some_and(|e| e.hp > 0 && !e.sheltered)
    }
    #[cfg(test)]
    pub fn order(
        &mut self,
        ids: &[u32],
        x: f32,
        y: f32,
        target: Option<u32>,
        attack_move: bool,
    ) -> Outcome {
        self.order_for(self.human, ids, x, y, target, attack_move)
    }
    pub fn stop(&mut self, ids: &[u32]) -> Outcome {
        for &id in ids {
            if self.owned(self.human, id as usize) {
                let e = &mut self.entities[id as usize];
                e.rally = None;
                e.schedule(Action::Idle, false);
            }
        }
        Ok(())
    }
    pub(crate) fn order_for(
        &mut self,
        p: usize,
        ids: &[u32],
        x: f32,
        y: f32,
        target: Option<u32>,
        attack_move: bool,
    ) -> Outcome {
        self.schedule_units(p, ids, (x, y), target, attack_move, false)
    }
    fn schedule_units(
        &mut self,
        p: usize,
        ids: &[u32],
        (x, y): (f32, f32),
        target: Option<u32>,
        attack_move: bool,
        shift: bool,
    ) -> Outcome {
        if !valid(x, y) {
            return Err("Choose a point inside the map");
        }
        if target.is_some_and(|id| !self.alive(id)) {
            return Err("Target lost");
        }
        if let Some(t) = target {
            let b = &self.entities[t as usize];
            if b.kind == Farm && b.p == p {
                return self.assign_farm(p, ids, t, shift);
            }
        }
        if shift
            && ids
                .iter()
                .any(|&id| self.owned(p, id as usize) && self.entities[id as usize].queue_full())
        {
            return Err("Order queue full");
        }
        let mut assigned = 0;
        let cols = (ids.len() as f32).sqrt().ceil().max(1.) as usize;
        for &id in ids {
            let i = id as usize;
            if !self.owned(p, i) {
                continue;
            }
            let e = &self.entities[i];
            if !e.kind.unit() {
                continue;
            }
            let action = if let Some(t) = target {
                let b = &self.entities[t as usize];
                if e.variant == Some(Variant::Ram) && !b.kind.structure() {
                    continue;
                }
                match (e.kind, b.kind) {
                    (Worker, k) if k.resource() => Action::Gather(t),
                    (Worker, Keep) if b.p == p && b.progress >= 1. => {
                        if self
                            .entities
                            .iter()
                            .filter(|u| u.hp > 0 && u.action == Action::Shelter(t))
                            .count()
                            >= 7
                        {
                            continue;
                        }
                        Action::Shelter(t)
                    }
                    (Worker, k)
                        if k.structure() && b.p == p && (b.progress < 1. || b.hp < b.max_hp) =>
                    {
                        Action::Build(t)
                    }
                    (Monk, Relic)
                        if !e.carrying || shift && matches!(e.action, Action::Deposit(_)) =>
                    {
                        Action::Collect(t)
                    }
                    (Monk, Monastery | Keep) if e.carrying && b.p == p && b.progress >= 1. => {
                        Action::Deposit(t)
                    }
                    (Trader, Post | Market)
                        if b.p != p && !self.enemy(p, b) && b.progress >= 1. =>
                    {
                        let Some(home) = self.nearest(p, i, Market) else {
                            continue;
                        };
                        if self.entities[home].dist2(b.x, b.y) < 36. {
                            continue;
                        }
                        Action::Trade(home as u32, t, false)
                    }
                    (k, _) if !matches!(k, Trader | Monk) && self.enemy(p, b) => Action::Attack(t),
                    _ => continue,
                }
            } else {
                let dx = (assigned % cols) as f32 - (cols - 1) as f32 * 0.5;
                let dy = (assigned / cols) as f32 - ((ids.len() - 1) / cols) as f32 * 0.5;
                Action::Move(
                    (x + dx * 0.88).clamp(0.2, 79.8),
                    (y + dy * 0.88).clamp(0.2, 79.8),
                    attack_move && !matches!(e.kind, Monk | Trader | Worker),
                )
            };
            if matches!(action, Action::Shelter(_)) && !matches!(e.action, Action::Shelter(_)) {
                self.entities[i].return_to = match e.action {
                    Action::Gather(_) | Action::Build(_) => Some(e.action),
                    _ => None,
                };
            }
            self.entities[i].schedule(action, shift);
            assigned += 1;
        }
        if assigned == 0 {
            match target.map(|id| &self.entities[id as usize]) {
                Some(t) if t.kind == Keep && t.p == p && t.garrison >= 7 => {
                    Err("Town Center full (7 villagers)")
                }
                _ => Err("Choose a unit that can do that"),
            }
        } else {
            Ok(())
        }
    }
    fn nearest(&self, p: usize, i: usize, kind: Kind) -> Option<usize> {
        let u = &self.entities[i];
        self.buildings
            .iter()
            .copied()
            .filter(|&n| {
                let b = &self.entities[n];
                b.p == p && b.kind == kind && b.hp > 0 && b.progress >= 1.
            })
            .min_by(|&a, &b| {
                self.entities[a]
                    .dist2(u.x, u.y)
                    .total_cmp(&self.entities[b].dist2(u.x, u.y))
            })
    }
    pub fn step(&mut self) {
        if self.winner.is_some() {
            return;
        }
        self.tick += 1;
        while self
            .strikes
            .front()
            .is_some_and(|fx| self.tick - fx.tick >= FX_TICKS)
        {
            self.strikes.pop_front();
        }
        for cast in &mut self.spell_fx {
            if cast.is_some_and(|fx| self.tick - fx.tick >= 14) {
                *cast = None;
            }
        }
        for cast in &mut self.casts {
            if cast.is_some_and(|fx| self.tick - fx.tick >= FX_TICKS) {
                *cast = None;
            }
        }
        for p in 0..CLANS {
            if self.players[p].dead {
                continue;
            }
            if p == 4 {
                let player = &mut self.players[p];
                player.book.advance(player.age);
            }
            self.income(p);
            if p != self.human && (self.tick + 7 * p as u32) % 20 == 1 {
                self.think(p);
            }
        }
        for bucket in &mut self.grid {
            bucket.clear()
        }
        for (n, e) in self.entities.iter().enumerate() {
            if e.p < NEUTRAL && e.hp > 0 && !e.sheltered {
                self.grid[grid_coord(e.x) + GROUPS * grid_coord(e.y)].push(n);
            }
        }
        for i in 0..self.entities.len() {
            let e = &mut self.entities[i];
            if e.shield > 0 && e.shield_until < self.tick {
                e.shield = 0;
            }
            if e.hp <= 0 || e.p >= NEUTRAL || e.sheltered {
                continue;
            }
            e.moving = false;
            e.delay = e.delay.saturating_sub(1);
            e.haste = e.haste.saturating_sub(1);
            if e.stun > 0 {
                e.stun -= 1;
                continue;
            }
            if e.kind.structure() {
                if e.progress >= 1. {
                    self.produce(i);
                    self.combat(i);
                }
                continue;
            }
            match e.action {
                Action::Idle | Action::Move(_, _, true) | Action::Attack(_) => self.combat(i),
                Action::Move(x, y, false) => {
                    if self.walk(i, x, y, 0.25) {
                        self.entities[i].assign(Action::Idle)
                    }
                }
                _ => self.work(i),
            }
            if !self.entities[i].pending.is_empty() {
                self.advance_orders(i);
            }
        }
        self.separate();
        self.check_win();
        if self.objectives && self.winner.is_none() {
            self.tick_objectives();
        }
    }
    fn check_win(&mut self) {
        let mut winner = None;
        for p in 0..CLANS {
            if self.players[p].dead {
                continue;
            }
            if self.entities[self.players[p].keep].hp <= 0 {
                self.players[p].dead = true;
                for i in 0..self.entities.len() {
                    if self.entities[i].p == p && self.entities[i].hp > 0 {
                        self.hurt(i, i32::MAX);
                    }
                }
            } else if winner.is_none() {
                winner = Some(p);
            }
        }
        if let Some(p) = winner {
            if self
                .players
                .iter()
                .all(|q| q.dead || q.team == self.players[p].team)
            {
                self.winner = Some(p);
                self.victory = Some(Keep);
            }
        }
    }
}
fn grid_coord(x: f32) -> usize {
    ((x / 4.) as usize).min(GROUPS - 1)
}
impl Entity {
    pub(crate) fn working(&self) -> bool {
        matches!(self.action, Action::Gather(_) | Action::Build(_))
    }

    pub(crate) fn dist2(&self, x: f32, y: f32) -> f32 {
        sqdist(self.x, self.y, x, y)
    }
    fn assign(&mut self, action: Action) {
        self.action = action;
        self.foe = None;
        self.moving = false;
    }
}
