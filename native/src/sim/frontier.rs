// Neutral resources, gates and wall sections use the same 80x80 tile grid.
// Walls are solid for everyone; a gate is open to its owner's team. Reverse
// routes are shared across a formation and invalidated whenever a tile changes.
use super::*;
use std::cell::RefCell;
use std::collections::{HashMap, VecDeque};

const WIDTH: usize = 80;
const CELLS: usize = WIDTH * WIDTH;
const OPEN: u8 = 0;
const SOLID: u8 = 255;
type Point = (f32, f32);

fn tile((x, y): Point) -> usize {
    (y as usize).min(WIDTH - 1) * WIDTH + (x as usize).min(WIDTH - 1)
}

pub fn wall_tiles(x: f32, y: f32, x2: f32, y2: f32) -> Vec<Point> {
    if !valid(x, y) || !valid(x2, y2) {
        return vec![];
    }
    let (a, b) = (x.floor(), y.floor());
    let (dx, dy) = (x2.floor() - a, y2.floor() - b);
    let total = dx.abs().max(dy.abs()) as usize;
    if total >= 24 {
        return vec![];
    }
    (0..=total)
        .map(|i| {
            let t = i as f32 / total.max(1) as f32;
            ((a + dx * t).round() + 0.5, (b + dy * t).round() + 0.5)
        })
        .collect()
}

pub(super) struct Barriers {
    team: Vec<u8>,
    count: usize,
    routes: RefCell<HashMap<(usize, usize), Vec<u16>>>,
}
impl Barriers {
    pub(super) fn new() -> Self {
        Self {
            team: vec![OPEN; CELLS],
            count: 0,
            routes: RefCell::new(HashMap::new()),
        }
    }
    pub(super) fn place(&mut self, x: f32, y: f32, team: usize, k: Kind) {
        let i = tile((x, y));
        self.count += usize::from(self.team[i] == OPEN);
        self.team[i] = if matches!(k, Gate | StoneGate) {
            team as u8 + 1
        } else {
            SOLID
        };
        self.routes.get_mut().clear();
    }
    pub(super) fn remove(&mut self, x: f32, y: f32) {
        let i = tile((x, y));
        self.count -= usize::from(self.team[i] != OPEN);
        self.team[i] = OPEN;
        self.routes.get_mut().clear();
    }
    fn blocks(&self, team: usize, index: usize) -> bool {
        self.team[index] != OPEN && self.team[index] != team as u8 + 1
    }
    // Grid traversal forbids corner cuts and high-speed tunneling.
    pub(super) fn clear(&self, team: usize, from: Point, to: Point, allow_goal: bool) -> bool {
        if self.count == 0 {
            return true;
        }
        let start = tile(from);
        let end = tile(to);
        if start == end {
            return true;
        }
        let mut n = start;
        let (dx, dy) = (to.0 - from.0, to.1 - from.1);
        let mut ax = if dx < 0. {
            from.0.fract()
        } else {
            1. - from.0.fract()
        };
        let mut ay = if dy < 0. {
            from.1.fract()
        } else {
            1. - from.1.fract()
        };
        while n != end {
            let a = ax * dy.abs();
            let b = ay * dx.abs();
            let ix = if n % WIDTH == end % WIDTH {
                n
            } else if dx < 0. {
                n - 1
            } else {
                n + 1
            };
            let iy = if n / WIDTH == end / WIDTH {
                n
            } else if dy < 0. {
                n - WIDTH
            } else {
                n + WIDTH
            };
            if a == b && ix != n && iy != n && (self.blocks(team, ix) || self.blocks(team, iy)) {
                return false;
            }
            if iy == n || (ix != n && a < b) {
                n = ix;
                ax += 1.;
            } else {
                n = iy;
                ay += 1.;
            }
            if (n != end || !allow_goal) && self.blocks(team, n) {
                return false;
            }
        }
        true
    }
    fn neighbors(i: usize) -> [usize; 4] {
        [
            if i % WIDTH > 0 { i - 1 } else { i },
            if i % WIDTH + 1 < WIDTH { i + 1 } else { i },
            if i >= WIDTH { i - WIDTH } else { i },
            if i + WIDTH < CELLS { i + WIDTH } else { i },
        ]
    }
    fn distances(&self, team: usize, end: usize) -> Vec<u16> {
        let mut d = vec![u16::MAX; CELLS];
        let mut q = VecDeque::from([end]);
        d[end] = 0;
        while let Some(i) = q.pop_front() {
            for j in Self::neighbors(i) {
                if d[j] == u16::MAX && !self.blocks(team, j) {
                    d[j] = d[i] + 1;
                    q.push_back(j);
                }
            }
        }
        d
    }
    pub(super) fn waypoint(&self, team: usize, from: Point, to: Point) -> Option<Point> {
        if self.clear(team, from, to, true) {
            return Some(to);
        }
        let (start, end) = (tile(from), tile(to));
        let mut cache = self.routes.borrow_mut();
        if cache.len() >= 128 {
            cache.clear();
        }
        let d = cache
            .entry((team, end))
            .or_insert_with(|| self.distances(team, end));
        let n = Self::neighbors(start)
            .into_iter()
            .filter(|&n| !self.blocks(team, n) && d[n] < d[start])
            .min_by_key(|&n| d[n])?;
        Some(((n % WIDTH) as f32 + 0.5, (n / WIDTH) as f32 + 0.5))
    }
}

impl Game {
    #[cfg(test)]
    pub fn wall_line(
        &mut self,
        ids: &[u32],
        kind: Kind,
        x: f32,
        y: f32,
        x2: f32,
        y2: f32,
    ) -> Outcome {
        self.wall_with_shift(ids, kind, (x, y), (x2, y2), false)
    }
    pub fn wall_with_shift(
        &mut self,
        ids: &[u32],
        kind: Kind,
        (x, y): Point,
        (x2, y2): Point,
        shift: bool,
    ) -> Outcome {
        if !matches!(kind, Palisade | Wall) {
            return Err("Choose a wall or palisade");
        }
        let p = self.human;
        if self.players[p].age < kind.min_age() {
            return Err("Stone walls require Age II");
        }
        let mut tiles = wall_tiles(x, y, x2, y2);
        tiles.retain(|&(a, b)| {
            !self.buildings.iter().any(|&n| {
                let e = &self.entities[n];
                e.p == p && e.hp > 0 && e.kind.barrier() && tile((e.x, e.y)) == tile((a, b))
            })
        });
        if tiles.is_empty() {
            return Err("Choose clear ground");
        }
        if !ids
            .iter()
            .any(|&id| self.owned(p, id as usize) && self.entities[id as usize].kind == Worker)
        {
            return Err("Select a villager first");
        }
        if !tiles.iter().all(|&(a, b)| self.free_site(kind, a, b, None)) {
            return Err("Clear the entire wall line first");
        }
        if shift
            && ids.iter().any(|&id| {
                let n = id as usize;
                self.owned(p, n) && self.entities[n].kind == Worker && self.entities[n].queue_full()
            })
        {
            return Err("Order queue full");
        }
        // Validate the entire line before paying. A failed drag spends nothing.
        let count = tiles.len() as i32;
        let stone = stone_cost(kind) * count;
        if self.players[p].stone < stone {
            return Err("Not enough stone");
        }
        self.players[p].spend(player_cost(p, kind).map(|v| v * count))?;
        self.players[p].stone -= stone;
        let mut first = None;
        for (a, b) in tiles.into_iter().rev() {
            let n = self.foundation(p, kind, a, b, None);
            self.entities[n].next_site = first;
            first = Some(n as u32);
        }
        for &id in ids {
            if self.owned(p, id as usize) && self.entities[id as usize].kind == Worker {
                self.entities[id as usize].schedule(Action::Build(first.unwrap()), shift);
            }
        }
        Ok(())
    }
    pub(super) fn resume_worker(&mut self, n: usize) {
        let saved = self.entities[n].return_to.take();
        let order = match saved {
            Some(saved @ (Action::Gather(id) | Action::Build(id)))
                if self.alive(id)
                    && (self.entities[id as usize].kind != Farm
                        || self.farm_free(id, n as u32)) =>
            {
                saved
            }
            _ => Action::Idle,
        };
        self.entities[n].sheltered = false;
        self.entities[n].assign(order);
    }
    // Shift + right-click repairs a damaged Town Center without taking
    // one of its seven shelter slots or pulling residents out of safety.
    pub fn repair_tc(&mut self, ids: &[u32]) -> Outcome {
        let p = self.human;
        let tc = self.players[p].keep;
        if !self.owned(p, tc) {
            return Err("Town Center lost");
        }
        if self.entities[tc].hp >= self.entities[tc].max_hp {
            return Err("Town Center already at full health");
        }
        let mut assigned = false;
        for &id in ids {
            let n = id as usize;
            if self.owned(p, n) && self.entities[n].kind == Worker {
                self.entities[n].schedule(Action::Build(tc as u32), false);
                assigned = true;
            }
        }
        if assigned {
            Ok(())
        } else {
            Err("Select an available villager to repair")
        }
    }
    pub fn unload(&mut self, id: u32) -> Outcome {
        self.unload_for(self.human, id)
    }
    pub(super) fn unload_for(&mut self, p: usize, id: u32) -> Outcome {
        let tc = id as usize;
        if !self.owned(p, tc) || self.entities[tc].kind != Keep {
            return Err("Select your Town Center");
        }
        let (x, y) = (self.entities[tc].x, self.entities[tc].y);
        let mut count = 0;
        for i in 0..self.entities.len() {
            let u = &self.entities[i];
            if u.p != p || u.hp <= 0 || u.action != Action::Shelter(id) {
                continue;
            }
            if u.sheltered {
                let next = (0..20)
                    .find_map(|j| {
                        let angle = (j + count * 3) as f32 * std::f32::consts::PI / 10.;
                        let to = (x + 2.15 * angle.cos(), y + 2.15 * angle.sin());
                        (valid(to.0, to.1)
                            && self.barriers.clear(self.players[p].team, (x, y), to, false))
                        .then_some(to)
                    })
                    .unwrap_or((x, y));
                self.entities[i].x = next.0;
                self.entities[i].y = next.1;
                self.entities[tc].garrison -= 1;
            }
            self.resume_worker(i);
            count += 1;
        }
        if count == 0 {
            Err("Town Center is empty")
        } else {
            Ok(())
        }
    }
}
