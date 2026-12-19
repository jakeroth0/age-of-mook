use super::*;

impl Player {
    fn spend(&mut self, paid: [i32; 3]) -> Outcome {
        let [f, w, g] = paid;
        if self.food < f || self.wood < w || self.gold < g {
            return Err("Not enough resources");
        }
        self.food -= f;
        self.wood -= w;
        self.gold -= g;
        Ok(())
    }
}

impl Game {
    pub fn build(&mut self, ids: &[u32], kind: Kind, x: f32, y: f32) -> Outcome {
        self.build_for(self.human, ids, kind, x, y)
    }
    pub(super) fn build_for(
        &mut self,
        p: usize,
        ids: &[u32],
        kind: Kind,
        x: f32,
        y: f32,
    ) -> Outcome {
        if !kind.structure() || kind == Keep || !valid(x, y) {
            return Err("Invalid construction site");
        }
        let workers = ids
            .iter()
            .map(|&id| id as usize)
            .filter(|&n| self.owned(p, n) && self.entities[n].kind == Worker)
            .collect::<Vec<_>>();
        if workers.is_empty() {
            return Err("Select a villager first");
        }
        let age = self.players[p].age;
        if age < 2 && matches!(kind, Workshop | Market | Monastery) {
            return Err("Requires Age II");
        }
        if kind == School {
            if p != 0 {
                return Err("Only Heron can build Military Schools");
            }
            if self
                .buildings
                .iter()
                .filter(|&&n| {
                    let b = &self.entities[n];
                    b.p == p && b.hp > 0 && b.kind == School
                })
                .count()
                >= age as usize + 1
            {
                return Err("Military School limit for this age");
            }
        }
        let mut a = x.floor() + 0.5;
        let mut b = y.floor() + 0.5;
        let free = |xx: f32, yy: f32| {
            let radius = kind.radius();
            xx >= radius
                && yy >= radius
                && xx <= 80. - radius
                && yy <= 80. - radius
                && self.entities.iter().all(|e| {
                    let d = radius + e.kind.radius();
                    e.hp <= 0 || e.kind.unit() || (xx - e.x).abs() >= d || (yy - e.y).abs() >= d
                })
        };
        let site = kind.material().and_then(|resource| {
            self.entities
                .iter()
                .filter(|e| e.kind == resource && e.hp > 0 && e.dist2(x, y) <= 2.25)
                .min_by(|u, v| u.dist2(x, y).total_cmp(&v.dist2(x, y)))
                .map(|e| e.id)
        });
        if let Some(node) = site {
            let t = &self.entities[node as usize];
            let mut best = f32::MAX;
            for dx in -4..=4 {
                for dy in -4..=4 {
                    let score = (dx * dx + dy * dy) as f32;
                    let (u, v) = (t.x + dx as f32, t.y + dy as f32);
                    if score < best && free(u, v) {
                        best = score;
                        a = u;
                        b = v;
                    }
                }
            }
            if best == f32::MAX {
                return Err("No clear station site nearby");
            }
        } else if !free(a, b) {
            return Err("Choose clear ground");
        }
        self.players[p].spend(player_cost(p, kind))?;
        let i = self.spawn(p, kind, a, b);
        let building = &mut self.entities[i];
        building.site = site;
        building.progress = 0.;
        building.hp = building.max_hp * 12 / 100;
        for n in workers {
            self.entities[n].assign(Action::Build(i as u32));
        }
        Ok(())
    }
    pub fn train(&mut self, id: u32, kind: Kind) -> Outcome {
        self.train_for(self.human, id, kind)
    }
    pub(super) fn train_for(&mut self, p: usize, id: u32, kind: Kind) -> Outcome {
        let n = id as usize;
        if !self.owned(p, n) || self.entities[n].progress < 1. {
            return Err("Choose a completed building");
        }
        let b = &mut self.entities[n];
        let age = self.players[p].age;
        if b.kind == School {
            if !matches!(kind, Spear | Archer | Rider | Siege) {
                return Err("Choose a military unit");
            }
            if kind == Rider && age < 2 {
                return Err("Riders require Age II at a school");
            }
            if kind == Siege && age < 3 {
                return Err("Bagel Bombard requires Age III");
            }
            if b.auto == kind {
                b.paused = !b.paused;
            } else {
                b.auto = kind;
                b.auto_left = kind.school_ticks();
                b.paused = false;
            }
            return Ok(());
        }
        if !matches!(
            (b.kind, kind),
            (Keep, Worker | Scout | Monk)
                | (Barracks, Spear)
                | (Range, Archer)
                | (Stable, Rider)
                | (Workshop, Siege)
                | (Monastery, Monk)
                | (Market, Trader)
        ) {
            return Err("This building cannot train that unit");
        }
        if age < 2 && matches!(kind, Monk | Siege | Trader) {
            return Err("Requires Age II");
        }
        if self.players[p].pop + self.players[p].reserved >= self.players[p].cap {
            return Err("Population full");
        }
        let total = scale(kind.ticks(), self.tuning[5], self.units[kind as usize][4]);
        self.enqueue(p, n, kind, total, player_cost(p, kind))?;
        self.players[p].reserved += 1;
        Ok(())
    }
    fn enqueue(&mut self, p: usize, n: usize, kind: Kind, total: u32, paid: [i32; 3]) -> Outcome {
        if self.entities[n].queue.len() >= 6 {
            return Err("Training queue full");
        }
        self.players[p].spend(paid)?;
        self.entities[n].queue.push(Job {
            kind,
            left: total,
            total,
            paid,
            bonus: 0,
        });
        Ok(())
    }
    pub fn cancel(&mut self, id: u32) -> Outcome {
        let n = id as usize;
        if !self.owned(self.human, n) {
            return Err("Select your own building");
        }
        let job = self.entities[n].queue.pop().ok_or("No queued orders")?;
        let p = &mut self.players[self.human];
        if job.kind.unit() {
            p.reserved -= 1;
        }
        p.food += job.paid[0];
        p.wood += job.paid[1];
        p.gold += job.paid[2];
        Ok(())
    }
    pub fn age_up(&mut self) -> Outcome {
        self.age_for(self.human)
    }
    pub(super) fn age_for(&mut self, p: usize) -> Outcome {
        let n = self.players[p].keep;
        if !self.owned(p, n) {
            return Err("Town Center lost");
        }
        if self.entities[n].queue.iter().any(|q| q.kind == Keep) {
            return Err("Already advancing");
        }
        match self.players[p].age {
            1 => self.enqueue(p, n, Keep, 180, [200, 0, 120]),
            2 => self.enqueue(p, n, Keep, 300, [400, 0, 250]),
            _ => Err("Already in Age III"),
        }
    }
    pub fn upgrade(&mut self, id: u32) -> Outcome {
        self.upgrade_for(self.human, id)
    }
    pub(super) fn upgrade_for(&mut self, p: usize, id: u32) -> Outcome {
        let n = id as usize;
        if !self.owned(p, n) {
            return Err("Select your own building");
        }
        let e = &self.entities[n];
        if e.kind.material().is_none() || e.progress < 1. {
            return Err("Select a completed resource camp");
        }
        if e.upgraded || !e.queue.is_empty() {
            return Err("Tools already upgraded or queued");
        }
        self.enqueue(p, n, e.kind, 120, [50, 0, 25])
    }
    pub(super) fn income(&mut self, p: usize) {
        let player = &mut self.players[p];
        player.cooldown = player.cooldown.saturating_sub(1);
        if self.tick % 10 != 0 {
            return;
        }
        player.gold += player.relics as i32;
        match p {
            0 => player.food += if self.tick % 20 == 0 { 2 } else { 1 },
            1 if player.age >= 2 && self.tick % 50 == 0 => player.gold += 1,
            2 => {
                let keep = &self.entities[player.keep];
                let nearby = self
                    .buildings
                    .iter()
                    .filter(|&&i| {
                        let b = &self.entities[i];
                        b.p == p
                            && b.kind != Keep
                            && b.progress >= 1.
                            && b.hp > 0
                            && keep.dist2(b.x, b.y) <= 144.
                    })
                    .count();
                player.bonus = match nearby {
                    0..=2 => 0,
                    3..=5 => 10,
                    _ => 20,
                };
            }
            5 if self.tick % 20 == 0 => {
                player.food += self
                    .buildings
                    .iter()
                    .filter(|&&i| {
                        let b = &self.entities[i];
                        b.p == p && b.kind == House && b.progress >= 1. && b.hp > 0
                    })
                    .count() as i32
            }
            _ => (),
        }
    }
    pub(super) fn housing(&mut self, p: usize) {
        let houses = self
            .buildings
            .iter()
            .filter(|&&i| {
                let b = &self.entities[i];
                b.p == p
                    && b.hp > 0
                    && b.progress >= 1.
                    && (b.kind == House || p == 4 && b.kind == Mill)
            })
            .count();
        self.players[p].cap = (14 + 8 * houses).min(LIMIT);
    }
    pub(super) fn produce(&mut self, i: usize) {
        let b = &mut self.entities[i];
        let (p, x, y) = (b.p, b.x, b.y);
        let pl = &mut self.players[p];
        let kind = if b.kind == School {
            if b.paused || pl.pop + pl.reserved >= pl.cap {
                return;
            }
            b.auto_left = b.auto_left.saturating_sub(1);
            if b.auto_left > 0 {
                return;
            }
            b.auto_left = b.auto.school_ticks();
            b.auto
        } else {
            let Some(job) = b.queue.first_mut() else {
                return;
            };
            job.bonus += pl.bonus;
            job.left = job.left.saturating_sub(1 + job.bonus / 100);
            job.bonus %= 100;
            if job.left > 0 || job.kind.unit() && pl.pop >= pl.cap {
                return;
            }
            let kind = b.queue.remove(0).kind;
            if kind == Keep {
                pl.age += 1;
                if p == 3 && pl.age == 2 {
                    let hp = scale(152, self.tuning[2], self.units[Rider as usize][2]) as i32;
                    for e in self
                        .entities
                        .iter_mut()
                        .filter(|u| u.p == p && u.kind == Rider && u.hp > 0)
                    {
                        e.hp += hp - e.max_hp;
                        e.max_hp = hp;
                    }
                }
                return;
            }
            if !kind.unit() {
                b.upgraded = true;
                return;
            }
            pl.reserved -= 1;
            kind
        };
        let offset = if y > 40. { -2. } else { 2. };
        let n = self.spawn(p, kind, x, (y + offset).clamp(0.3, 79.7));
        if kind == Trader {
            self.entities[n].site = Some(i as u32);
        }
    }
    fn storage(&self, p: usize, i: usize) -> u32 {
        self.nearest(p, i, Monastery)
            .unwrap_or(self.players[p].keep) as u32
    }
    pub(super) fn work(&mut self, i: usize) {
        let me = &self.entities[i];
        let (p, action) = (me.p, me.action);
        let (id, reach) = match action {
            Action::Gather(id) => (id, 1.35),
            Action::Build(id) => (id, 0.95),
            Action::Collect(id) | Action::Deposit(id) => (id, 0.65),
            Action::Trade(home, partner, back) => {
                if !self.alive(home) || !self.alive(partner) {
                    self.entities[i].assign(Action::Idle);
                    return;
                }
                (if back { home } else { partner }, 0.75)
            }
            _ => return,
        };
        let j = id as usize;
        let target = &self.entities[j];
        if target.hp <= 0 {
            let next = match action {
                Action::Gather(_) => self
                    .entities
                    .iter()
                    .filter(|e| e.hp > 0 && e.kind == target.kind && e.dist2(me.x, me.y) < 121.)
                    .min_by(|a, b| a.dist2(me.x, me.y).total_cmp(&b.dist2(me.x, me.y)))
                    .map_or(Action::Idle, |e| Action::Gather(e.id)),
                Action::Deposit(_) => Action::Deposit(self.storage(p, i)),
                _ => Action::Idle,
            };
            self.entities[i].assign(next);
            return;
        }
        let (x, y, kind) = (target.x, target.y, target.kind);
        if !self.walk(i, x, y, reach + kind.radius()) {
            return;
        }
        self.entities[i].hit = self.tick;
        match action {
            Action::Gather(_) => {
                let r = kind as usize - Food as usize;
                let mut pct = 100;
                for &n in &self.buildings {
                    let b = &self.entities[n];
                    if b.p == p
                        && b.hp > 0
                        && b.progress >= 1.
                        && b.kind.material() == Some(kind)
                        && b.dist2(x, y) <= 49.
                    {
                        pct = if b.upgraded { 130 } else { 115 };
                        if pct == 130 {
                            break;
                        }
                    }
                }
                if p == 1 {
                    pct += 15;
                }
                let pl = &mut self.players[p];
                pl.bank[r] += [19, 17, 14][r] * pct * self.tuning[4] as u32;
                let earned = (pl.bank[r] / 1000000) as i32;
                if earned > 0 {
                    pl.bank[r] %= 1000000;
                    self.entities[j].hp -= earned;
                    match kind {
                        Food => pl.food += earned,
                        Wood => pl.wood += earned,
                        _ => pl.gold += earned,
                    }
                }
            }
            Action::Build(_) => {
                let b = &mut self.entities[j];
                if b.progress < 1. {
                    let total = if p == 5 {
                        kind.ticks() * 4 / 5
                    } else {
                        kind.ticks()
                    };
                    let gain = b.max_hp - b.max_hp * 12 / 100;
                    b.hp += ((b.build_ticks + 1) as i32 * gain) / total as i32
                        - (b.build_ticks as i32 * gain) / total as i32;
                    b.build_ticks += 1;
                    b.progress = b.build_ticks as f32 / total as f32;
                    if b.progress >= 1. {
                        self.housing(p);
                    }
                } else if b.hp < b.max_hp {
                    b.hp += 1;
                }
                let b = &self.entities[j];
                if b.progress >= 1. && b.hp >= b.max_hp {
                    let next = b
                        .site
                        .filter(|&id| self.alive(id))
                        .map_or(Action::Idle, Action::Gather);
                    self.entities[i].assign(next);
                }
            }
            Action::Collect(_) => {
                self.entities[j].hp = 0;
                self.entities[i].carrying = true;
                let home = self.storage(p, i);
                self.entities[i].assign(Action::Deposit(home));
            }
            Action::Deposit(_) => {
                self.entities[j].stored += 1;
                self.players[p].relics += 1;
                self.entities[i].carrying = false;
                self.entities[i].assign(Action::Idle);
            }
            Action::Trade(home, partner, back) => {
                if back {
                    let t = &self.entities[partner as usize];
                    let distance = (t.dist2(x, y) / 100.).ceil() as i32;
                    self.players[p].gold += distance * if self.players[p].age >= 3 { 3 } else { 2 };
                }
                self.entities[i].assign(Action::Trade(home, partner, !back));
            }
            _ => (),
        }
    }
}
