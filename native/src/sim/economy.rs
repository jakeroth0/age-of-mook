use super::*;

impl Player {
    pub(super) fn spend(&mut self, paid: [i32; 3]) -> Outcome {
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

struct ConstructionSite {
    x: f32,
    y: f32,
    resource: Option<u32>,
    replaces: Option<u32>,
}
impl Entity {
    pub(crate) fn blocks_site(&self, kind: Kind, x: f32, y: f32) -> bool {
        if self.hp <= 0 || self.sheltered {
            return false;
        }
        if self.kind.unit() {
            return kind.barrier() && x.floor() == self.x.floor() && y.floor() == self.y.floor();
        }
        let d = kind.radius() + self.kind.radius();
        (x - self.x).abs() < d && (y - self.y).abs() < d
    }
}
impl Game {
    pub(crate) fn build_requirements(&self, p: usize, kind: Kind) -> Outcome {
        if p >= CLANS || self.players[p].dead {
            return Err("No active Town Center");
        }
        let age = self.players[p].age;
        if age < kind.min_age() {
            return Err(match kind.min_age() {
                4 => "Requires Age IV",
                3 => "Requires Age III",
                _ => "Requires Age II",
            });
        }
        if kind == Monument {
            if !self.objectives {
                return Err("Enable objective victories before starting");
            }
            if self.buildings.iter().any(|&id| {
                let b = &self.entities[id];
                b.p == p && b.kind == Monument && b.hp > 0
            }) {
                return Err("Each clan can build only one Monument");
            }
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
        Ok(())
    }

    pub(crate) fn free_site(&self, kind: Kind, xx: f32, yy: f32, skip: Option<u32>) -> bool {
        let radius = kind.radius();
        xx >= radius
            && yy >= radius
            && xx <= BOUNDS - radius
            && yy <= BOUNDS - radius
            && self
                .entities
                .iter()
                .all(|e| skip == Some(e.id) || !e.blocks_site(kind, xx, yy))
    }
    pub(super) fn foundation(
        &mut self,
        p: usize,
        kind: Kind,
        x: f32,
        y: f32,
        site: Option<u32>,
    ) -> usize {
        let i = self.spawn(p, kind, x, y);
        let building = &mut self.entities[i];
        building.site = site;
        building.progress = 0.;
        building.hp = building.max_hp * 12 / 100;
        if matches!(kind, Gate | StoneGate) {
            self.barriers.place(x, y, self.players[p].team, Wall);
        }
        i
    }
    /// The field preview and the construction command share the same gate
    /// replacement and gather-site snapping rules. No world state is changed.
    pub(crate) fn preview_foundation(
        &self,
        kind: Kind,
        x: f32,
        y: f32,
    ) -> Option<((f32, f32), Option<u32>)> {
        self.placement(self.human, kind, x, y)
            .ok()
            .map(|site| ((site.x, site.y), site.resource))
    }
    #[cfg(test)]
    pub fn preview_site(&self, kind: Kind, x: f32, y: f32) -> Option<(f32, f32)> {
        self.preview_foundation(kind, x, y).map(|site| site.0)
    }
    fn placement(
        &self,
        p: usize,
        kind: Kind,
        x: f32,
        y: f32,
    ) -> Result<ConstructionSite, &'static str> {
        if !kind.structure() || kind == Keep || !valid(x, y) {
            return Err("Invalid construction site");
        }
        if kind == Farm {
            let (x, y) = self
                .farm_site(p, x, y)
                .ok_or("Choose a clear plot by the mill or on open ground")?;
            return Ok(ConstructionSite {
                x,
                y,
                resource: None,
                replaces: None,
            });
        }
        let mut a = x.floor() + 0.5;
        let mut b = y.floor() + 0.5;
        let replace = if matches!(kind, Gate | StoneGate) {
            self.entities
                .iter()
                .find(|e| {
                    e.hp > 0
                        && e.p == p
                        && e.progress >= 1.
                        && e.x == a
                        && e.y == b
                        && matches!((kind, e.kind), (Gate, Palisade) | (StoneGate, Wall))
                })
                .map(|e| e.id)
        } else {
            None
        };
        let free = |xx: f32, yy: f32| self.free_site(kind, xx, yy, replace);
        let site = kind.material().and_then(|resource| {
            self.entities
                .iter()
                .filter(|e| {
                    e.kind.resource()
                        && e.kind.harvest() == resource
                        && e.hp > 0
                        && e.dist2(x, y) <= 2.25
                })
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
        Ok(ConstructionSite {
            x: a,
            y: b,
            resource: site,
            replaces: replace,
        })
    }
    #[cfg(test)]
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
        self.schedule_build(p, ids, kind, x, y, false)
    }
    pub fn build_with_shift(
        &mut self,
        ids: &[u32],
        kind: Kind,
        x: f32,
        y: f32,
        shift: bool,
    ) -> Outcome {
        self.schedule_build(self.human, ids, kind, x, y, shift)
    }
    fn schedule_build(
        &mut self,
        p: usize,
        ids: &[u32],
        kind: Kind,
        x: f32,
        y: f32,
        shift: bool,
    ) -> Outcome {
        if !kind.structure() || kind == Keep || !valid(x, y) {
            return Err("Invalid construction site");
        }
        let mut workers = ids
            .iter()
            .map(|&id| id as usize)
            .filter(|&n| self.owned(p, n) && self.entities[n].kind == Worker)
            .collect::<Vec<_>>();
        if workers.is_empty() {
            return Err("Select a villager first");
        }
        self.build_requirements(p, kind)?;
        let site = self.placement(p, kind, x, y)?;
        if kind == Farm {
            let worker = self.choose_farmer(p, ids, site.x, site.y, shift)?;
            workers.clear();
            workers.push(worker);
        }
        if shift && workers.iter().any(|&n| self.entities[n].queue_full()) {
            return Err("Order queue full");
        }
        if self.players[p].stone < stone_cost(kind) {
            return Err("Not enough stone");
        }
        self.players[p].spend(player_cost(p, kind))?;
        self.players[p].stone -= stone_cost(kind);
        if let Some(id) = site.replaces {
            self.hurt(id as usize, i32::MAX);
        }
        let i = self.foundation(p, kind, site.x, site.y, site.resource);
        for n in workers {
            self.entities[n].schedule(Action::Build(i as u32), shift);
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
    pub(super) fn enqueue(
        &mut self,
        p: usize,
        n: usize,
        kind: Kind,
        total: u32,
        paid: [i32; 3],
    ) -> Outcome {
        if self.entities[n].queue.len() >= 6 {
            return Err("Training queue full");
        }
        self.players[p].spend(paid)?;
        self.entities[n].queue.push(Job {
            kind,
            left: total,
            total,
            paid,
            choice: None,
            variant: None,
            tech: None,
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
    #[cfg(test)]
    pub fn age_up(&mut self) -> Outcome {
        self.choose_age(1)
    }
    pub fn choose_age(&mut self, choice: usize) -> Outcome {
        self.branch_for(self.human, choice)
    }
    pub(super) fn age_for(&mut self, p: usize) -> Outcome {
        let choice = (p + self.players[p].age as usize + self.tick as usize / 100) % 2;
        self.branch_for(p, choice)
    }
    fn branch_for(&mut self, p: usize, choice: usize) -> Outcome {
        if choice >= 2 {
            return Err("Select a valid branch");
        }
        let n = self.players[p].keep;
        if !self.owned(p, n) {
            return Err("Town Center lost");
        }
        if self.entities[n].queue.iter().any(|q| q.kind == Keep) {
            return Err("Already advancing");
        }
        let age = self.players[p].age;
        let duration = match age {
            1 => 180,
            2 => 300,
            3 => 450,
            _ => return Err("Already in Age IV"),
        };
        self.enqueue(p, n, Keep, duration, age_cost(age))?;
        self.entities[n].queue.last_mut().unwrap().choice = Some(choice);
        Ok(())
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
    pub(crate) const DISTRICT_RADIUS: f32 = 12.;
    pub(crate) const CAMP_RADIUS: f32 = 7.;

    pub(crate) fn district_home(&self, p: usize) -> &Entity {
        &self.entities[self.players[p].keep]
    }

    pub(crate) fn district_buildings(&self, p: usize) -> impl Iterator<Item = &Entity> {
        let keep = self.district_home(p);
        self.buildings
            .iter()
            .map(|&id| &self.entities[id])
            .filter(move |b| {
                b.p == p
                    && b.kind != Keep
                    && !b.kind.barrier()
                    && b.progress >= 1.
                    && b.hp > 0
                    && keep.dist2(b.x, b.y) <= Self::DISTRICT_RADIUS.powi(2)
            })
    }

    pub(crate) fn district_bonus(count: usize) -> u32 {
        match count {
            0..=2 => 0,
            3..=5 => 10,
            _ => 20,
        }
    }

    pub(super) fn income(&mut self, p: usize) {
        let player = &mut self.players[p];
        player.cooldown = player.cooldown.saturating_sub(1);
        // Oil starts with the Age II advance. Each house has its own garden.
        // Neither pays a partial interval at the next global clock boundary.
        if p == 1 && player.age >= 2 && (self.tick - player.age_ii_tick) % 50 == 0 {
            player.gold += 1;
        }
        if p == 5 {
            player.food += self
                .buildings
                .iter()
                .filter(|&&i| {
                    let b = &self.entities[i];
                    b.p == p
                        && b.kind == House
                        && b.progress >= 1.
                        && b.hp > 0
                        && self.tick > b.completed_tick
                        && (self.tick - b.completed_tick) % 20 == 0
                })
                .count() as i32;
        }
        if self.tick % 10 != 0 {
            return;
        }
        player.gold += player.relics as i32;
        if self.tick % 100 == 0 {
            player.food += player.bonuses.food;
            player.wood += player.bonuses.wood;
            player.gold += player.bonuses.gold;
            player.stone += player.bonuses.stone;
        }
        match p {
            0 => player.food += if self.tick % 20 == 0 { 2 } else { 1 },
            2 => {
                let count = self.district_buildings(p).count();
                self.players[p].bonus = Self::district_bonus(count);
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
        let (kind, variant) = if b.kind == School {
            if b.paused || pl.pop + pl.reserved >= pl.cap {
                return;
            }
            b.auto_bonus += pl.bonuses.speed;
            b.auto_left = b.auto_left.saturating_sub(1 + b.auto_bonus / 100);
            b.auto_bonus %= 100;
            if b.auto_left > 0 {
                return;
            }
            b.auto_left = b.auto.school_ticks();
            (b.auto, None)
        } else {
            let Some(job) = b.queue.first_mut() else {
                return;
            };
            job.bonus += pl.bonus + pl.bonuses.speed;
            job.left = job.left.saturating_sub(1 + job.bonus / 100);
            job.bonus %= 100;
            if job.left > 0 || job.kind.unit() && pl.pop >= pl.cap {
                return;
            }
            let job = b.queue.remove(0);
            let kind = job.kind;
            if let Some(index) = job.tech {
                let tech = crate::paths::RESEARCH[index];
                pl.researched[index] = true;
                pl.bonuses.add(tech.effect, tech.value);
                return;
            }
            if kind == Keep {
                let chosen = job.choice.unwrap();
                let branch = crate::paths::PATHS[p][pl.age as usize - 1][chosen];
                pl.choices[pl.age as usize - 1] = Some(chosen);
                pl.bonuses.add(branch.effect, branch.value);
                pl.age += 1;
                if pl.age == 2 {
                    pl.age_ii_tick = self.tick;
                    pl.deeds |= Event::Glasses.mark(p) | Event::Oil.mark(p);
                }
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
            (kind, job.variant)
        };
        let offset = if y > 40. { -2. } else { 2. };
        let mut launch = (x, (y + offset).clamp(0.3, 79.7));
        if !self
            .barriers
            .clear(self.players[p].team, (x, y), launch, false)
        {
            launch = [(x + 2., y), (x - 2., y), (x, y - offset)]
                .into_iter()
                .find(|&to| {
                    valid(to.0, to.1)
                        && self.barriers.clear(self.players[p].team, (x, y), to, false)
                })
                .unwrap_or((x, y));
        }
        let n = match variant {
            Some(v) => self.spawn_specialist(p, v, launch.0, launch.1),
            None => self.spawn(p, kind, launch.0, launch.1),
        };
        if kind == Trader {
            self.entities[n].site = Some(i as u32);
        }
        if self.entities[i].kind == School {
            self.players[p].deeds |= Event::Graduate.mark(p);
        }
        if p == DAVIS && kind == Archer && variant.is_none() {
            self.players[p].deeds |= Event::Practice.mark(p);
        }
        self.follow_rally(i, n);
    }
    fn storage(&self, p: usize, i: usize) -> u32 {
        self.nearest(p, i, Monastery)
            .unwrap_or(self.players[p].keep) as u32
    }
    // Keep the farm panel in sync with the actual income calculation.
    pub fn camp_bonus(&self, p: usize, kind: Kind, x: f32, y: f32) -> u32 {
        let mut pct = 0;
        for &n in &self.buildings {
            let b = &self.entities[n];
            if b.p == p
                && b.hp > 0
                && b.progress >= 1.
                && b.kind.material() == Some(kind.harvest())
                && b.dist2(x, y) <= Self::CAMP_RADIUS.powi(2)
            {
                pct = if b.upgraded { 30 } else { 15 };
                if pct == 30 {
                    break;
                }
            }
        }
        pct
    }
    pub(super) fn work(&mut self, i: usize) {
        let me = &self.entities[i];
        let (p, action) = (me.p, me.action);
        let (id, reach) = match action {
            Action::Gather(id) => (id, 1.35),
            Action::Shelter(id) => (id, 0.6),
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
                Action::Gather(_) if !me.pending.is_empty() => Action::Idle,
                Action::Gather(_) if target.kind != Farm => self
                    .entities
                    .iter()
                    .filter(|e| e.hp > 0 && e.kind == target.kind && e.dist2(me.x, me.y) < 121.)
                    .min_by(|a, b| a.dist2(me.x, me.y).total_cmp(&b.dist2(me.x, me.y)))
                    .map_or(Action::Idle, |e| Action::Gather(e.id)),
                Action::Deposit(_) => Action::Deposit(self.storage(p, i)),
                Action::Build(_) => target.next_site.map_or(Action::Idle, Action::Build),
                _ => Action::Idle,
            };
            self.entities[i].assign(next);
            return;
        }
        let (x, y, kind) = (target.x, target.y, target.kind);
        if kind == Deer
            && !target.hunted
            && matches!(action, Action::Gather(_))
            && target.dist2(me.x, me.y) <= 3.5 * 3.5
        {
            if me.delay == 0 {
                let from = (me.x, me.y);
                let hunter = &mut self.entities[i];
                hunter.delay = 10;
                hunter.hit = self.tick;
                hunter.flip = y - hunter.y > x - hunter.x;
                let deer = &mut self.entities[j];
                deer.hunt_ticks += 1;
                deer.hunted = deer.hunt_ticks >= 2;
                if self.strikes.len() == MAX_STRIKES {
                    self.strikes.pop_front();
                }
                self.strikes.push_back(Strike {
                    tick: self.tick,
                    shooter: i as u32,
                    player: p,
                    weapon: Archer,
                    variant: None,
                    victim: Deer,
                    from,
                    to: (x, y),
                    charged: false,
                    lethal: deer.hunted,
                    catapult: false,
                });
            }
            return;
        }
        // Work starts at the field edge. Walk into the crop while planting,
        // so farmers stay inside their assigned plot even in a full ring.
        if kind == Farm {
            if !self.walk(i, x, y, 1.) {
                return;
            }
            self.walk(i, x, y, 0.55);
        } else if !self.walk(i, x, y, reach + kind.radius()) {
            return;
        }
        self.entities[i].hit = self.tick;
        match action {
            Action::Shelter(_) => {
                if self.entities[j].garrison < 7 {
                    self.entities[j].garrison += 1;
                    let u = &mut self.entities[i];
                    u.sheltered = true;
                    u.moving = false;
                    u.x = x;
                    u.y = y;
                } else {
                    self.resume_worker(i);
                }
            }
            Action::Gather(_) => {
                let (r, rate) = match kind {
                    Food => (0, 19),
                    Deer => (0, 25),
                    Farm => (0, 17),
                    Wood => (1, 17),
                    Gold => (2, 14),
                    Stone => (3, 14),
                    _ => return,
                };
                let mut pct = 100 + self.camp_bonus(p, kind, x, y);
                if p == 1 {
                    pct += 15;
                }
                let pl = &mut self.players[p];
                pl.bank[r] += rate * pct * self.tuning[4] as u32;
                let earned = (pl.bank[r] / 1000000) as i32;
                if earned > 0 {
                    pl.bank[r] %= 1000000;
                    let earned = if kind == Farm {
                        earned
                    } else {
                        let take = earned.min(self.entities[j].hp);
                        self.entities[j].hp -= take;
                        take
                    };
                    match kind {
                        Food | Farm | Deer => pl.food += earned,
                        Wood => pl.wood += earned,
                        Stone => pl.stone += earned,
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
                        b.completed_tick = self.tick;
                        if matches!(kind, Gate | StoneGate) {
                            self.barriers.place(x, y, self.players[p].team, kind);
                        }
                        self.housing(p);
                    }
                } else if b.hp < b.max_hp {
                    b.hp += 1;
                }
                let b = &self.entities[j];
                if b.progress >= 1. && b.hp >= b.max_hp {
                    // Complete a single dragged wall before moving on. Explicit
                    // orders take priority over a farm or camp's auto-gather.
                    let next = if let Some(next) = b.next_site {
                        Action::Build(next)
                    } else if !self.entities[i].pending.is_empty() {
                        Action::Idle
                    } else if kind == Farm && self.farm_free(id, i as u32) {
                        Action::Gather(id)
                    } else {
                        b.site
                            .filter(|&id| self.alive(id))
                            .map_or(Action::Idle, Action::Gather)
                    };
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
                let delivered = back && !self.entities[i].pending.is_empty();
                self.entities[i].assign(if delivered {
                    Action::Idle
                } else {
                    Action::Trade(home, partner, !back)
                });
            }
            _ => (),
        }
    }
}
