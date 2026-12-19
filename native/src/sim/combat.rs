use super::*;

fn counter(kind: Kind) -> Option<Kind> {
    match kind {
        Spear => Some(Rider),
        Rider => Some(Archer),
        Archer => Some(Spear),
        _ => None,
    }
}
impl Game {
    fn nearby(&self, x: f32, y: f32, r: f32) -> impl Iterator<Item = usize> + '_ {
        let (left, right) = (grid_coord(x - r), grid_coord(x + r));
        (grid_coord(y - r)..=grid_coord(y + r)).flat_map(move |row| {
            self.grid[row * GROUPS + left..=row * GROUPS + right]
                .iter()
                .flatten()
                .copied()
        })
    }
    pub(super) fn walk(&mut self, i: usize, x: f32, y: f32, reach: f32) -> bool {
        let u = &self.entities[i];
        let (dx, dy) = (x - u.x, y - u.y);
        let length = (dx * dx + dy * dy).sqrt();
        if length <= reach {
            return true;
        }
        let speed = match u.kind {
            Worker => 2.35,
            Scout if u.p == 0 => 5.76,
            Scout => 4.8,
            Rider if u.p == 5 => 4.37,
            Rider => 3.8,
            Siege if u.p == 0 && self.players[0].age >= 3 => 1.45,
            Siege => 1.8,
            Trader => 3.25,
            Monk => 3.,
            _ => 2.5,
        };
        let haste = if u.haste > 0 {
            1. + 0.35 * self.tuning[6] as f32 / 100.
        } else {
            1.
        };
        let stride = (speed * haste * self.tuning[0] as f32 / (100. * HZ)
            * (self.units[u.kind as usize][0] as f32 / 100.))
            .min(length);
        let (mut a, mut b) = (u.x + dx * stride / length, u.y + dy * stride / length);
        // Move around the nearer side of building footprints. Pick a stable
        // side at an exact tie, even for a centered charge at a distant base.
        for n in self.nearby(u.x, u.y, 4.) {
            let wall = &self.entities[n];
            if wall.hp <= 0 || !wall.kind.structure() || wall.dist2(x, y) < 0.1 {
                continue;
            }
            let r = wall.kind.radius() + u.kind.radius() * 0.65;
            if wall.dist2(a, b) >= r * r {
                continue;
            }
            let (sx, sy) = (u.x - wall.x, u.y - wall.y);
            if sx * dx + sy * dy >= 0. {
                continue;
            }
            let dir = if sx * dy >= sy * dx { 1. } else { -1. };
            let d = (sx * sx + sy * sy).sqrt().max(0.01);
            a = u.x - dir * sy * stride / d;
            b = u.y + dir * sx * stride / d;
            break;
        }
        let unit = &mut self.entities[i];
        unit.flip = b - unit.y > a - unit.x;
        unit.x = a.clamp(0.15, 79.85);
        unit.y = b.clamp(0.15, 79.85);
        unit.moving = true;
        false
    }
    pub(super) fn separate(&mut self) {
        for i in 0..self.entities.len() {
            let u = &self.entities[i];
            if u.hp <= 0 || !u.kind.unit() {
                continue;
            }
            let (mut mx, mut my) = (0., 0.);
            for j in self.nearby(u.x, u.y, 1.25) {
                if j == i {
                    continue;
                }
                let q = &self.entities[j];
                if q.hp <= 0 || !q.kind.unit() {
                    continue;
                }
                let (x, y) = (u.x - q.x, u.y - q.y);
                let d2 = x * x + y * y;
                let min = (u.kind.radius() + q.kind.radius()) * 0.94;
                if d2 >= min * min {
                    continue;
                }
                if d2 < 0.00001 {
                    mx += if i < j { -0.1 } else { 0.1 };
                    my += if i % 2 == 0 { 0.1 } else { -0.1 };
                } else {
                    let k = (min / d2.sqrt() - 1.) * 0.28;
                    mx += x * k;
                    my += y * k;
                }
            }
            let e = &mut self.entities[i];
            e.x = (e.x + mx.clamp(-0.085, 0.085)).clamp(0.15, 79.85);
            e.y = (e.y + my.clamp(-0.085, 0.085)).clamp(0.15, 79.85);
        }
    }
    pub(super) fn hurt(&mut self, i: usize, damage: i32) {
        let e = &mut self.entities[i];
        if e.hp <= 0 || e.p >= 6 || damage <= 0 {
            return;
        }
        e.hp = (e.hp - damage).max(0);
        if e.hp != 0 {
            return;
        }
        let (p, kind, x, y) = (e.p, e.kind, e.x, e.y);
        let pl = &mut self.players[p];
        if kind.unit() {
            pl.pop -= 1;
        }
        pl.reserved -= e.queue.iter().filter(|q| q.kind.unit()).count();
        e.queue.clear();
        let dropped = e.stored + usize::from(e.carrying);
        pl.relics -= e.stored;
        e.carrying = false;
        e.stored = 0;
        if kind == House || kind == Mill && p == 4 {
            self.housing(p);
        }
        for j in 0..dropped {
            let angle = j as f32 * 2.4;
            self.spawn(
                NEUTRAL,
                Relic,
                (x + angle.cos() * 0.5).clamp(0.5, 79.5),
                (y + angle.sin() * 0.5).clamp(0.5, 79.5),
            );
        }
    }
    fn weapon(&self, e: &Entity) -> (f32, f32, u32) {
        let p = e.p;
        let age = self.players[p].age;
        let (base, range, delay) = match e.kind {
            Worker => (5., 0.55, 12),
            Scout if p == 5 => (10., 0.6, 10),
            Scout => (6., 0.6, 10),
            Spear => (11., 1.05, 10),
            Rider => (14., 0.65, 10),
            Archer => (
                9.,
                if p == 3 && age >= 2 {
                    7.
                } else if p == 5 {
                    6.6
                } else {
                    5.6
                },
                12,
            ),
            Siege if p == 0 && age >= 3 => (53., 10.5, 45),
            Siege => (34., 9., 30),
            Keep => return (13., 6.5 + if p == 4 { (age - 1) as f32 } else { 0. }, 10),
            Tower => return (15., if p == 5 { 8.5 } else { 7. }, 12),
            _ => return (0., 0., 0),
        };
        let elite = if age >= 3 && e.kind != Worker {
            1.25
        } else {
            1.
        };
        let peanut = if p == 4 && matches!(e.kind, Archer | Siege) {
            1.25
        } else {
            1.
        };
        (
            base * elite * peanut * self.tuning[1] as f32 / 100.
                * (self.units[e.kind as usize][1] as f32 / 100.),
            range,
            scale(delay, self.tuning[3], self.units[e.kind as usize][3]),
        )
    }
    pub(super) fn combat(&mut self, i: usize) {
        let e = &self.entities[i];
        let (p, x, y, kind, action) = (e.p, e.x, e.y, e.kind, e.action);
        let fixed = kind.structure();
        if (fixed && e.delay > 0) || (kind == Worker && action == Action::Idle) {
            return;
        }
        let (attack, range, interval) = self.weapon(e);
        if attack <= 0. {
            return;
        }
        let sight = if fixed {
            range + 1.5
        } else if kind == Scout {
            4.5
        } else if kind == Siege {
            range + 1.5
        } else {
            8.
        };
        let mut target = None;
        if let Action::Attack(id) = action {
            if self.alive(id) {
                target = Some(id as usize)
            } else {
                self.entities[i].assign(Action::Idle);
                return;
            }
        } else {
            if let Some(id) = e.foe {
                let t = &self.entities[id as usize];
                if t.hp > 0 && t.dist2(x, y) < (sight + 2.).powi(2) {
                    target = Some(id as usize);
                }
            }
            if fixed || target.is_none() && (i + self.tick as usize) % 3 == 0 {
                let mut best = f32::MAX;
                for j in self.nearby(x, y, sight) {
                    let t = &self.entities[j];
                    let dist = t.dist2(x, y);
                    if !self.enemy(p, t)
                        || dist > sight * sight
                        || fixed && dist > (range + t.kind.radius()).powi(2)
                    {
                        continue;
                    }
                    let score = dist
                        + if kind == Siege && t.kind == Keep {
                            -180.
                        } else if kind == Siege && t.kind.structure() {
                            -80.
                        } else if counter(kind) == Some(t.kind) {
                            -5.
                        } else if t.kind.structure() {
                            20.
                        } else {
                            0.
                        };
                    if score < best {
                        best = score;
                        target = Some(j);
                    }
                }
            }
        }
        self.entities[i].foe = target.map(|n| n as u32);
        let Some(j) = target else {
            if let Action::Move(x, y, true) = action {
                if self.walk(i, x, y, 0.25) {
                    self.entities[i].assign(Action::Idle);
                }
            }
            return;
        };
        let t = &self.entities[j];
        let (a, b, other, q) = (t.x, t.y, t.kind, t.p);
        let reach = range + other.radius();
        if t.dist2(x, y) > reach * reach {
            if !fixed {
                self.walk(i, a, b, reach);
            }
            return;
        }
        let e = &mut self.entities[i];
        if e.delay > 0 {
            return;
        }
        let charge = p == 1 && kind == Rider && (e.hit == 0 || self.tick - e.hit >= 30);
        e.hit = self.tick;
        e.delay = interval;
        e.flip = b - y > a - x;
        let mult = if counter(kind) == Some(other) {
            if kind == Spear {
                3.
            } else {
                2.25
            }
        } else if kind == Rider && other == Siege {
            2.5
        } else if kind == Rider && p == 2 && other == Rider {
            1.5
        } else if other.structure() {
            match kind {
                Siege => 3.5,
                Spear if p == 4 => 2.,
                Archer | Tower | Keep => 0.6,
                _ => 1.,
            }
        } else {
            1.
        };
        self.hurt(
            j,
            ((attack * mult).round() as i32).max(1) + if charge { 10 } else { 0 },
        );
        // Only store the original location of the hit. Projectiles will never
        // track targets through fog, or depend on later movement or conversion.
        if self.strikes.len() == MAX_STRIKES {
            self.strikes.pop_front();
        }
        self.strikes.push_back(Strike {
            tick: self.tick,
            shooter: i as u32,
            player: p,
            weapon: kind,
            victim: other,
            from: (x, y),
            to: (a, b),
            charged: charge,
            lethal: self.entities[j].hp == 0,
            catapult: kind == Siege && p == 0 && self.players[p].age < 3,
        });
        if p == 2 && kind.unit() {
            let snack = self.players[q].food.min(if kind == Rider { 6 } else { 3 });
            self.players[q].food -= snack;
            self.players[p].food += snack;
        }
        if kind == Siege {
            let splash: Vec<_> = self
                .nearby(a, b, 2.1)
                .filter(|&k| {
                    k != j
                        && self.enemy(p, &self.entities[k])
                        && self.entities[k].dist2(a, b) <= 4.41
                })
                .collect();
            for n in splash {
                self.hurt(n, (attack * 0.75).round() as i32);
            }
        }
    }
    pub fn power(&mut self, x: f32, y: f32) -> Outcome {
        self.power_for(self.human, x, y)
    }
    pub(super) fn power_for(&mut self, p: usize, x: f32, y: f32) -> Outcome {
        if self.winner.is_some() || self.players[p].dead {
            return Err("No active Town Center");
        }
        if !valid(x, y) {
            return Err("Target outside the map");
        }
        if self.players[p].cooldown > 0 {
            return Err("Power recharging");
        }
        let radius = [4.5, 5.5, 3.5, 5.5, 5., 6.][p];
        self.casts[p] = Some(PowerCast {
            tick: self.tick,
            at: (x, y),
            radius,
        });
        self.players[p].cooldown = [520, 450, 550, 480, 500, 500][p];
        let strength = self.tuning[6] as f32 / 100.;
        let duration = ([15, 30, 0, 0, 60, 80][p] * self.tuning[7] as u32 + 50) / 100;
        for i in 0..self.entities.len() {
            let e = &self.entities[i];
            if e.hp <= 0 || e.dist2(x, y) > radius * radius {
                continue;
            }
            if p == 5 {
                if e.p == p && e.kind.unit() {
                    let t = &mut self.entities[i];
                    t.hp = (t.hp + (30. * strength).round() as i32).min(t.max_hp);
                    if duration > 0 && strength > 0. {
                        t.haste = duration + 1;
                    }
                }
                continue;
            }
            if !self.enemy(p, e) {
                continue;
            }
            let worker = if e.kind == Worker { 0.55 } else { 1. };
            self.hurt(
                i,
                ([46., 32., 72., 43., 0.][p] * strength * worker).round() as i32,
            );
            let t = &mut self.entities[i];
            if t.kind.unit() || p == 4 {
                t.stun = t.stun.max(duration);
            }
            if p == 1 && t.kind.unit() {
                t.x += (x - t.x) * 0.8;
                t.y += (y - t.y) * 0.8;
            }
        }
        self.check_win();
        Ok(())
    }
}
