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
        let team = self.players[u.p].team;
        let start = (u.x, u.y);
        let goal = (x, y);
        if u.dist2(x, y) <= reach * reach && self.barriers.clear(team, start, goal, true) {
            return true;
        }
        let Some((x, y)) = self.barriers.waypoint(team, start, goal) else {
            return false;
        };
        let (dx, dy) = (x - u.x, y - u.y);
        let length = (dx * dx + dy * dy).sqrt();
        if length <= f32::EPSILON {
            return false;
        }
        let speed = match u.kind {
            Worker => 2.35,
            Scout if u.p == 0 => 5.76,
            Scout => 4.8,
            Rider if u.p == 5 => 4.37,
            Rider => 3.8,
            Spear if u.variant == Some(Variant::Guard) => 2.3,
            Archer if u.variant == Some(Variant::Crossbow) => 2.4,
            Siege if u.variant == Some(Variant::Ram) => 1.65,
            Siege if u.variant == Some(Variant::Behemoth) => 1.35,
            Siege if u.p == 0 && self.players[0].age >= 3 => 1.45,
            Siege => 1.8,
            Trader => 3.25,
            Monk => 3.,
            _ => 2.5,
        };
        let mut haste = if u.haste > 0 {
            1. + 0.35 * self.tuning[6] as f32 / 100.
        } else {
            1.
        };
        if u.trail_until > 0 && self.tick <= u.trail_until {
            haste = haste.max(1. + crate::cards::CARDS[3].value as f32 / 100.);
        }
        let stride = (speed * haste * self.tuning[0] as f32 / (100. * HZ)
            * (self.units[u.kind as usize][0] as f32 / 100.))
            .min(length);
        let (mut a, mut b) = (u.x + dx * stride / length, u.y + dy * stride / length);
        // Move around the nearer side of building footprints. Pick a stable
        // side at an exact tie, even for a centered charge at a distant base.
        for n in self.nearby(u.x, u.y, 4.) {
            let wall = &self.entities[n];
            if wall.hp <= 0
                || !wall.kind.structure()
                || wall.kind.barrier()
                || wall.kind == Farm
                || wall.dist2(x, y) < 0.1
            {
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
        if !self.barriers.clear(team, start, (a, b), false) {
            // A waypoint near a corner may be beyond the diagonal boundary.
            // Slide within the current row or column until that turn is safe.
            if self.barriers.clear(team, start, (a, u.y), false) {
                b = u.y;
            } else if self.barriers.clear(team, start, (u.x, b), false) {
                a = u.x;
            } else {
                return false;
            }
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
            if u.hp <= 0 || u.sheltered || !u.kind.unit() {
                continue;
            }
            let (mut mx, mut my) = (0., 0.);
            for j in self.nearby(u.x, u.y, 1.25) {
                if j == i {
                    continue;
                }
                let q = &self.entities[j];
                if q.hp <= 0 || q.sheltered || !q.kind.unit() {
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
            let a = (e.x + mx.clamp(-0.085, 0.085)).clamp(0.15, 79.85);
            let b = (e.y + my.clamp(-0.085, 0.085)).clamp(0.15, 79.85);
            if self
                .barriers
                .clear(self.players[e.p].team, (e.x, e.y), (a, b), false)
            {
                e.x = a;
                e.y = b;
            }
        }
    }
    pub(super) fn hurt(&mut self, i: usize, damage: i32) {
        let e = &mut self.entities[i];
        if e.hp <= 0 || e.p >= NEUTRAL || damage <= 0 {
            return;
        }
        let absorbed = if self.tick <= e.shield_until {
            damage.min(e.shield)
        } else {
            0
        };
        e.shield -= absorbed;
        e.hp = (e.hp - (damage - absorbed)).max(0);
        if e.hp != 0 {
            return;
        }
        let (p, kind, x, y) = (e.p, e.kind, e.x, e.y);
        if kind == Monument {
            self.monument_ticks[p] = 0;
        }
        if kind.barrier() {
            self.barriers.remove(x, y);
        }
        let pl = &mut self.players[p];
        if kind.unit() {
            pl.pop -= 1;
        }
        pl.reserved -= e.queue.iter().filter(|q| q.kind.unit()).count();
        e.queue.clear();
        let dropped = e.stored + usize::from(e.carrying);
        pl.relics -= e.stored;
        let dropped_relics = e.stored > 0;
        e.carrying = false;
        e.stored = 0;
        if dropped_relics && self.objectives {
            let team = self.players[p].team;
            if self
                .players
                .iter()
                .filter(|pl| pl.team == team && !pl.dead)
                .map(|pl| pl.relics)
                .sum::<usize>()
                < 3
            {
                self.relic_ticks[team] = 0;
            }
        }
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
    // Base firing distance for both the world overlay and collision checks.
    // The combat test adds the target radius separately.
    pub(crate) fn structure_range(&self, p: usize, kind: Kind) -> f32 {
        match kind {
            Keep => {
                6.5 + if p == 4 {
                    (self.players[p].age - 1) as f32
                } else {
                    0.
                }
            }
            Tower if p == 5 => 8.5,
            Tower => 7.,
            Castle => 9.,
            _ => 0.,
        }
    }
    fn weapon(&self, e: &Entity) -> (f32, f32, u32) {
        let p = e.p;
        let age = self.players[p].age;
        let (base, range, delay) = match e.kind {
            Worker => (5., 0.55, 12),
            Scout if p == 5 => (10., 0.6, 10),
            Scout => (6., 0.6, 10),
            Spear if e.variant == Some(Variant::Guard) => (13., 0.75, 10),
            Spear => (11., 1.05, 10),
            Rider => (14., 0.65, 10),
            Archer => (
                if e.variant == Some(Variant::Crossbow) {
                    12.
                } else {
                    9.
                },
                if p == 3 && age >= 2 {
                    7.
                } else if p == 5 || (p == DAVIS && e.variant.is_none()) {
                    6.6
                } else {
                    5.6
                },
                if e.variant == Some(Variant::Crossbow) {
                    14
                } else {
                    12
                },
            ),
            Siege if e.variant == Some(Variant::Ram) => (50., 1., 20),
            Siege if e.variant == Some(Variant::Behemoth) => (52., 5.5, 40),
            Siege if p == 0 && age >= 3 => (53., 10.5, 45),
            Siege => (34., 9., 30),
            Keep => {
                return (
                    13. + 2. * e.garrison as f32 + self.players[p].bonuses.damage(Keep),
                    self.structure_range(p, Keep),
                    10,
                )
            }
            Tower => {
                return (
                    15. + self.players[p].bonuses.damage(Tower),
                    self.structure_range(p, Tower),
                    12,
                )
            }
            Castle => {
                return (
                    26. + self.players[p].bonuses.damage(Castle),
                    self.structure_range(p, Castle),
                    12,
                )
            }
            _ => return (0., 0., 0),
        };
        let elite = if age >= 3 && e.kind != Worker {
            1.25
        } else {
            1.
        };
        let peanut =
            if p == 4 && e.variant != Some(Variant::Ram) && matches!(e.kind, Archer | Siege) {
                1.25
            } else {
                1.
            };
        (
            (base * elite * peanut + self.players[p].bonuses.damage(e.kind))
                * self.tuning[1] as f32
                / 100.
                * (self.units[e.kind as usize][1] as f32 / 100.),
            range,
            scale(delay, self.tuning[3], self.units[e.kind as usize][3]),
        )
    }
    pub(super) fn combat(&mut self, i: usize) {
        let e = &self.entities[i];
        let (p, x, y, kind, action) = (e.p, e.x, e.y, e.kind, e.action);
        let fixed = kind.structure();
        let variant = e.variant;
        let ram = variant == Some(Variant::Ram);
        let behemoth = variant == Some(Variant::Behemoth);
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
        } else if behemoth {
            10.
        } else if kind == Siege && !ram {
            range + 1.5
        } else if variant == Some(Variant::Guard) {
            7.
        } else if kind == Archer && p == 3 && self.players[p].age >= 2 {
            10.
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
                if self.enemy(p, t) && t.dist2(x, y) < (sight + 2.).powi(2) {
                    target = Some(id as usize);
                }
            }
            if fixed || target.is_none() && (i + self.tick as usize) % 3 == 0 {
                let mut best = f32::MAX;
                for j in self.nearby(x, y, sight) {
                    let t = &self.entities[j];
                    let dist = t.dist2(x, y);
                    if !self.enemy(p, t)
                        || (ram && !t.kind.structure())
                        || dist > sight * sight
                        || fixed && dist > (range + t.kind.radius()).powi(2)
                    {
                        continue;
                    }
                    if range < 3.
                        && !self.barriers.clear(
                            self.players[p].team,
                            (x, y),
                            (t.x, t.y),
                            t.kind.barrier(),
                        )
                    {
                        continue;
                    }
                    let score = dist
                        + if kind == Siege && t.kind == Keep {
                            -180.
                        } else if kind == Siege && t.kind.structure() {
                            -80.
                        } else if variant == Some(Variant::Crossbow)
                            && (matches!(t.variant, Some(Variant::Guard | Variant::Behemoth))
                                || t.kind == Rider)
                        {
                            -8.
                        } else if variant.is_none()
                            && counter(kind) == Some(t.kind)
                            && t.variant != Some(Variant::Guard)
                        {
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
        // A sealed base has no walking route. An attack-move or a direct
        // attack can still open a breach. Prefer the wall in the direction
        // of the target, and resume the original order when it falls.
        if !fixed && !matches!(action, Action::Idle) {
            let team = self.players[p].team;
            let goal = target
                .map(|n| (self.entities[n].x, self.entities[n].y))
                .or_else(|| match action {
                    Action::Move(a, b, true) => Some((a, b)),
                    _ => None,
                });
            if let Some(goal) = goal {
                if (range < 3. || sqdist(x, y, goal.0, goal.1) > range * range)
                    && self.barriers.waypoint(team, (x, y), goal).is_none()
                {
                    let breach = self
                        .buildings
                        .iter()
                        .copied()
                        .filter(|&n| {
                            let b = &self.entities[n];
                            b.kind.barrier()
                                && self.enemy(p, b)
                                && self.barriers.clear(team, (x, y), (b.x, b.y), true)
                        })
                        .min_by_key(|&n| {
                            let b = &self.entities[n];
                            ((b.dist2(x, y).sqrt() + b.dist2(goal.0, goal.1).sqrt()) * 100.) as u32
                        });
                    if breach.is_some() {
                        target = breach;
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
        let defender = t.variant;
        let reach = range + other.radius();
        if t.dist2(x, y) > reach * reach
            || (range < 3.
                && !self
                    .barriers
                    .clear(self.players[p].team, (x, y), (a, b), other.barrier()))
        {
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
        let mult = if ram {
            1.
        } else if variant.is_none()
            && counter(kind) == Some(other)
            && defender != Some(Variant::Guard)
        {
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
                Siege if behemoth => 2.,
                Siege => 3.5,
                Spear if p == 4 => 2.,
                Archer | Tower | Keep | Castle => 0.6,
                _ => 1.,
            }
        } else {
            1.
        };
        let pierce = variant == Some(Variant::Crossbow)
            && (matches!(defender, Some(Variant::Guard | Variant::Behemoth)) || other == Rider);
        let attack_damage = (attack * mult).round() as i32 + if charge || pierce { 10 } else { 0 };
        let armor = self.players[q].bonuses.resistance(kind, other)
            + defender.map_or(0, |v| v.resistance(kind));
        self.hurt(j, (attack_damage - armor).max(1));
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
            variant,
            victim: other,
            from: (x, y),
            to: (a, b),
            charged: charge,
            lethal: self.entities[j].hp == 0,
            catapult: kind == Siege && !ram && p == 0 && self.players[p].age < 3,
        });
        if variant.is_none() {
            let event = match (p, kind) {
                (0, Siege) if self.players[p].age >= 3 => Some(Event::Bagel),
                (1, Rider) if charge => Some(Event::Charge),
                (2, Spear) => Some(Event::Pride),
                (2, Siege) => Some(Event::Cookie),
                (3, Archer) => Some(Event::Music),
                (3, Rider) if self.players[p].age >= 2 => Some(Event::King),
                (4, Spear) if other.structure() => Some(Event::Climb),
                (4, Siege) => Some(Event::Peanut),
                (5, Scout) => Some(Event::Tony),
                (5, Siege) => Some(Event::Titan),
                (DAVIS, Siege) => Some(Event::Drive),
                _ => None,
            };
            if let Some(deed) = event {
                self.players[p].deeds |= deed.mark(p);
            }
        }
        if p == 2 && kind.unit() {
            let snack = self.players[q].food.min(if kind == Rider { 6 } else { 3 });
            self.players[q].food -= snack;
            self.players[p].food += snack;
            if snack > 0 && kind == Rider {
                self.players[p].deeds |= Event::Heist.mark(p);
            }
        }
        if kind == Siege && !ram {
            let mut splash: Vec<_> = self
                .nearby(a, b, 2.1)
                .filter(|&k| {
                    k != j
                        && self.enemy(p, &self.entities[k])
                        && self.entities[k].dist2(a, b) <= 4.41
                })
                .collect();
            let fraction = if behemoth {
                // Hit the four nearest enemies, breaking distance ties by id.
                splash.sort_unstable_by(|&l, &r| {
                    self.entities[l]
                        .dist2(a, b)
                        .total_cmp(&self.entities[r].dist2(a, b))
                        .then(l.cmp(&r))
                });
                splash.truncate(4);
                0.5
            } else {
                0.75
            };
            for n in splash {
                let t = &self.entities[n];
                let armor = self.players[t.p].bonuses.resistance(kind, t.kind)
                    + t.variant.map_or(0, |v| v.resistance(kind));
                self.hurt(n, ((attack * fraction).round() as i32 - armor).max(1));
            }
        }
    }
    pub fn power(&mut self, x: f32, y: f32) -> Outcome {
        self.power_for(self.human, x, y)
    }
    pub(super) fn power_for(&mut self, p: usize, x: f32, y: f32) -> Outcome {
        if self.winner.is_some() || p >= CLANS || self.players[p].dead {
            return Err("No active Town Center");
        }
        if !valid(x, y) {
            return Err("Target outside the map");
        }
        if self.players[p].cooldown > 0 {
            return Err("Power recharging");
        }
        if p == 4 {
            if !self.point_in_sight(p, x, y) {
                return Err("Scout this area first");
            }
            self.players[p].book.spend(5)?;
        }
        // Fore! shares Chip Chord's balance, including worker protection.
        let (radius, cooldown, effect_ticks, damage) = match p {
            0 => (4.5, 520, 15, 46.),
            1 => (5.5, 450, 30, 32.),
            2 => (3.5, 550, 0, 72.),
            3 | DAVIS => (5.5, 480, 0, 43.),
            4 => (5., 500, 60, 0.),
            5 => (6., 500, 80, 0.),
            _ => return Err("Unknown clan"),
        };
        self.casts[p] = Some(PowerCast {
            tick: self.tick,
            at: (x, y),
            radius,
        });
        self.players[p].cooldown = cooldown;
        let strength = self.tuning[6] as f32 / 100.;
        let duration = (effect_ticks * self.tuning[7] as u32 + 50) / 100;
        for i in 0..self.entities.len() {
            let e = &self.entities[i];
            if e.hp <= 0 || e.sheltered || e.dist2(x, y) > radius * radius {
                continue;
            }
            if p == 5 {
                if e.p == p && e.kind.unit() {
                    let t = &mut self.entities[i];
                    if t.kind == Rider {
                        self.players[p].deeds |= Event::Coconut.mark(p);
                    }
                    t.hp = (t.hp + (30. * strength).round() as i32).min(t.max_hp);
                    if duration > 0 && strength > 0. {
                        t.haste = duration + 1;
                    }
                }
                continue;
            }
            if !self.enemy(p, e) || (p == 4 && !self.point_in_sight(p, e.x, e.y)) {
                continue;
            }
            if e.kind.unit() {
                self.players[p].deeds |= Event::Burp.mark(p) | Event::Hook.mark(p);
            }
            if e.kind.unit() || matches!(e.kind, Tower | Castle | Keep) {
                self.players[p].deeds |= Event::Flash.mark(p);
            }
            if p == DAVIS {
                self.players[p].deeds |= Event::Birdie.mark(p);
            }
            let worker = if e.kind == Worker { 0.55 } else { 1. };
            self.hurt(i, (damage * strength * worker).round() as i32);
            let t = &mut self.entities[i];
            if t.kind.unit() {
                // Camera Flash is strongest against static defenses. Keep a
                // formation's response window even when the whole line is hit.
                let ticks = if p == 4 { (duration + 1) / 3 } else { duration };
                t.stun = t.stun.max(ticks);
            } else if p == 4 && matches!(t.kind, Tower | Castle | Keep) {
                t.stun = t.stun.max(duration);
            }
            if p == 1 && t.kind.unit() {
                let to = (t.x + (x - t.x) * 0.8, t.y + (y - t.y) * 0.8);
                if self
                    .barriers
                    .clear(self.players[t.p].team, (t.x, t.y), to, false)
                {
                    t.x = to.0;
                    t.y = to.1;
                }
            }
        }
        self.check_win();
        Ok(())
    }
}
