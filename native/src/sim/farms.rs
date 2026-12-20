use super::*;

// World-space offsets shared with the LAN edition. Keep the order stable so a
// series of orders on the mill fills a compact field, skipping occupied plots.
const RING: [(f32, f32); 8] = [
    (0., -2.),
    (2., -2.),
    (2., 0.),
    (2., 2.),
    (0., 2.),
    (-2., 2.),
    (-2., 0.),
    (-2., -2.),
];

impl Game {
    // Preview, construction and AI all ask for the same snapped site. The
    // nearest mill wins even when an adjacent farm has already been placed.
    pub fn farm_site(&self, p: usize, x: f32, y: f32) -> Option<(f32, f32)> {
        if !valid(x, y) || self.players.get(p).is_none_or(|q| q.dead) || self.winner.is_some() {
            return None;
        }
        let nearest = |kind: Kind, distance: f32| {
            self.buildings
                .iter()
                .map(|&i| &self.entities[i])
                .filter(|b| {
                    b.p == p && b.hp > 0 && b.kind == kind && b.dist2(x, y) <= distance * distance
                })
                .min_by(|a, b| {
                    a.dist2(x, y)
                        .total_cmp(&b.dist2(x, y))
                        .then(a.id.cmp(&b.id))
                })
        };
        let anchor = nearest(Mill, 4.5).or_else(|| nearest(Farm, 3.5));
        let (u, v) = if let Some(b) = anchor {
            if b.kind == Mill && b.dist2(x, y) <= 1. {
                return RING
                    .iter()
                    .map(|&(dx, dy)| (b.x + dx, b.y + dy))
                    .find(|&(u, v)| self.free_site(Farm, u, v, None));
            }
            // Match JavaScript Math.round for negative half-integers too.
            let snap = |at: f32, origin: f32| origin + 2. * ((at - origin) * 0.5 + 0.5).floor();
            (snap(x, b.x), snap(y, b.y))
        } else {
            (x.floor() + 0.5, y.floor() + 0.5)
        };
        self.free_site(Farm, u, v, None).then_some((u, v))
    }

    // A worker reserves the plot as soon as the order is given. Deriving the
    // reservation from current and queued actions releases it on death or stop.
    fn farmer(&self, id: u32) -> Option<u32> {
        let b = self.entities.get(id as usize)?;
        if b.hp <= 0 || b.kind != Farm {
            return None;
        }
        self.entities
            .iter()
            .find(|w| {
                w.hp > 0
                    && !w.sheltered
                    && w.p == b.p
                    && w.kind == Worker
                    && std::iter::once(&w.action)
                        .chain(&w.pending)
                        .any(|&a| matches!(a, Action::Gather(n) | Action::Build(n) if n == id))
            })
            .map(|w| w.id)
    }

    pub fn farming(&self, id: u32) -> bool {
        self.farmer(id).is_some()
    }

    // Assign just one of the selected villagers, leaving other jobs intact.
    // Repeated orders while a group is selected therefore spread workers out.
    pub(crate) fn choose_farmer(
        &self,
        p: usize,
        ids: &[u32],
        x: f32,
        y: f32,
        shift: bool,
    ) -> Result<usize, &'static str> {
        let rank = |w: &Entity| match w.action {
            Action::Idle => 0,
            Action::Build(n) | Action::Gather(n)
                if self.entities[n as usize].kind == Farm && self.alive(n) =>
            {
                if self.entities[n as usize].progress < 1. {
                    4
                } else {
                    3
                }
            }
            Action::Build(_) => 2,
            _ => 1,
        };
        let priority = |w: &Entity| {
            if shift {
                w.pending.len() * 5 + rank(w)
            } else {
                rank(w)
            }
        };
        let worker = ids
            .iter()
            .filter_map(|&id| self.entities.get(id as usize))
            .filter(|w| w.kind == Worker && self.owned(p, w.id as usize))
            .min_by(|a, b| {
                priority(a)
                    .cmp(&priority(b))
                    .then_with(|| a.dist2(x, y).total_cmp(&b.dist2(x, y)))
                    .then(a.id.cmp(&b.id))
            })
            .ok_or("Select a villager first")?;
        if shift && worker.queue_full() {
            return Err("Order queue full");
        }
        if !shift && rank(worker) == 4 {
            return Err("Select another villager or finish the current farm");
        }
        Ok(worker.id as usize)
    }

    pub(super) fn farm_free(&self, site: u32, worker: u32) -> bool {
        self.farmer(site).is_none_or(|id| id == worker)
    }

    pub(super) fn assign_farm(&mut self, p: usize, ids: &[u32], id: u32, shift: bool) -> Outcome {
        if !self.owned(p, id as usize) {
            return Err("Choose an active farm of your own");
        }
        let b = &self.entities[id as usize];
        let worker = if let Some(owner) = self.farmer(id) {
            if !ids.contains(&owner) {
                return Err("Farm occupied. Build another farm");
            }
            if shift {
                // This worker is already due at this site.
                return Ok(());
            }
            owner as usize
        } else {
            self.choose_farmer(p, ids, b.x, b.y, shift)?
        };
        let action = if b.progress < 1. || b.hp < b.max_hp {
            Action::Build(id)
        } else {
            Action::Gather(id)
        };
        self.entities[worker].schedule(action, shift);
        Ok(())
    }
}
