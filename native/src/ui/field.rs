use super::*;

pub(super) struct Ground {
    tile: Vec<u32>,
}
impl Ground {
    pub(super) fn new() -> Self {
        let mut seed = 1234567u32;
        let mut rand = || {
            seed = seed.wrapping_mul(1664525).wrapping_add(1013904223);
            seed >> 24
        };
        // Combine four scales of seamless, bilinearly filtered grass color noise.
        let mut field = vec![0f32; 512 * 512];
        for (size, weight) in [(128, 0.28), (32, 0.23), (8, 0.17), (1, 0.32)] {
            let n = 512 / size;
            let data = (0..n * n).map(|_| rand() as f32).collect::<Vec<_>>();
            for j in 0..512 {
                for i in 0..512 {
                    let (x, y) = (i / size, j / size);
                    let (a, b) = (
                        (i % size) as f32 / size as f32,
                        (j % size) as f32 / size as f32,
                    );
                    let l = |y: usize| data[y * n + x] * (1. - a) + data[y * n + (x + 1) % n] * a;
                    field[j * 512 + i] += weight * ((1. - b) * l(y) + b * l((y + 1) % n));
                }
            }
        }
        let tile = field
            .iter()
            .map(|&t| blend(0x2e593a, 0xa7b55e, t as u32))
            .collect();
        Self { tile }
    }
}
fn tile(x: f32, y: f32) -> usize {
    (y.clamp(0., 79.99) as usize) * 80 + (x.clamp(0., 79.99) as usize)
}
impl App {
    pub(super) fn project(&self, x: f32, y: f32) -> (i32, i32) {
        let (a, b) = (x - self.cam.0, y - self.cam.1);
        (
            640 + ((a - b) * 33. * self.zoom).round() as i32,
            310 + ((a + b) * 17. * self.zoom).round() as i32,
        )
    }
    pub(super) fn unproject(&self, (x, y): (i32, i32)) -> (f32, f32) {
        let (dx, dy) = (
            (x - 640) as f32 / (66. * self.zoom),
            (y - 310) as f32 / (34. * self.zoom),
        );
        (self.cam.0 + dy + dx, self.cam.1 + dy - dx)
    }
    pub(super) fn discover(&mut self) {
        for k in &mut self.seen {
            *k = (*k).min(1)
        }
        let team = self.game.players[self.me].team;
        if self.game.players[self.me].dead {
            self.seen.fill(2);
            return;
        }
        for e in &self.game.entities {
            if e.p >= 6 || e.hp <= 0 || self.game.players[e.p].team != team {
                continue;
            }
            let r = match e.kind {
                Scout if e.p == 2 => 18,
                Keep | Scout => 15,
                Tower => 11,
                Archer | Siege => 10,
                _ => 7,
            };
            let (a, b) = (e.x as i32, e.y as i32);
            for j in (b - r).max(0)..=(b + r).min(79) {
                for i in (a - r).max(0)..=(a + r).min(79) {
                    if (i - a).pow(2) + (j - b).pow(2) <= r * r {
                        self.seen[(80 * j + i) as usize] = 2
                    }
                }
            }
        }
    }
    fn visible(&self, e: &Entity) -> bool {
        e.hp > 0
            && (e.p == self.me
                || self.seen[tile(e.x, e.y)] == 2
                || e.p >= 6 && self.seen[tile(e.x, e.y)] == 1)
    }
    fn position(&self, e: &Entity) -> (i32, i32) {
        let (x, y) = self
            .previous
            .get(e.id as usize)
            .copied()
            .unwrap_or((e.x, e.y));
        self.project(x + (e.x - x) * self.phase, y + (e.y - y) * self.phase)
    }
    pub(super) fn hit(&self) -> Option<u32> {
        let mut best = (1.01f32, None);
        for e in &self.game.entities {
            if !self.visible(e) {
                continue;
            }
            let (x, y) = self.position(e);
            let (w, h) = match e.kind {
                Wood => (22., 58.),
                Food | Gold => (25., 29.),
                Relic => (19., 49.),
                Tower => (28., 83.),
                House | Mine | Lumber | Mill | Post => (31., 56.),
                Rider | Scout | Siege => (25., 45.),
                k if troop(k) => (17., 38.),
                _ => (67., 100.),
            };
            let dx = (self.pos.0 - x) as f32 / self.zoom;
            let dy = (self.pos.1 - y) as f32 / self.zoom;
            let score = (dx / w).powi(2) + ((dy + h * 0.4) / (h * 0.65)).powi(2);
            if score < best.0 {
                best = (score, Some(e.id))
            }
        }
        best.1
    }
    fn grass(&self, c: &mut Canvas) {
        let (ox, oy) = self.project(0., 0.);
        let inv = 1. / self.zoom;
        for j in 58..552 {
            let yy = (j - oy) as f32 * inv;
            let by = yy / 34.;
            for i in 0..W {
                let xx = (i - ox) as f32 * inv;
                let bx = xx / 66.;
                let (x, y) = (by + bx, by - bx);
                let n = if x >= 0. && x < 80. && y >= 0. && y < 80. {
                    self.seen[(y as usize) * 80 + x as usize]
                } else {
                    0
                };
                let mut col = 0x0e202b;
                if n > 0 {
                    let idx = ((yy as i32 * 2) & 511) * 512 + ((xx as i32) & 511);
                    col = self.terrain.tile[idx as usize];
                    let road = (x - 40.)
                        .abs()
                        .min((y - 40.).abs())
                        .min(((x - 40.).abs() - (y - 40.).abs()).abs() * 0.72);
                    if road < 0.63 {
                        col = blend(col, 0xcaaf7e, if road < 0.50 { 154 } else { 75 })
                    }
                    if n == 1 {
                        col = blend(col, 0x091729, 144)
                    }
                } else {
                    let r = (((i * 171 + j * 713) ^ (j * 7 + i * 9)) & 63) as u32;
                    col = blend(col, 0x193c4b, r);
                }
                c.pixels[(j * W + i) as usize] = col;
            }
        }
        for &(x, y) in &self.landmarks {
            let (a, b) = self.project(x, y);
            if self.seen[tile(x, y)] != 0 {
                c.oval(
                    a,
                    b,
                    (126. * self.zoom) as i32,
                    (61. * self.zoom) as i32,
                    0xb29968,
                    75,
                    false,
                )
            }
        }
    }
    pub(super) fn field(&mut self, c: &mut Canvas) {
        self.grass(c);
        let mut sprites = vec![];
        let z = self.zoom;
        for e in &self.game.entities {
            if self.visible(e) {
                let (x, y) = self.position(e);
                if (-180..=W + 180).contains(&x) && (0..=870).contains(&y) {
                    sprites.push((y, x, e.id))
                }
            }
        }
        sprites.sort_unstable();
        let hover = if self.page == Page::Play && (60..550).contains(&self.pos.1) {
            self.hit()
        } else {
            None
        };
        for (y, x, id) in sprites {
            let e = &self.game.entities[id as usize];
            let owned = e.p < 6;
            let selected = self.selected.contains(&id);
            let team = if owned { COLORS[e.p] } else { GOLD };
            let unit = troop(e.kind);
            let radius = if unit {
                16.
            } else if matches!(
                e.kind,
                Keep | Barracks | Workshop | School | Stable | Market | Monastery | Range
            ) {
                64.
            } else {
                25.
            };
            let rx = (radius * z) as i32;
            c.oval(x, y, rx, rx / 2, 0x0e241b, 83, false);
            if selected || hover == Some(id) {
                c.oval(
                    x,
                    y,
                    rx + 2,
                    rx / 2 + 1,
                    if selected { PAPER } else { GOLD },
                    240,
                    true,
                )
            }
            let strike = e.hit > 0 && self.game.tick.saturating_sub(e.hit) < 3;
            let f = if !unit {
                0
            } else if strike {
                3
            } else if e.moving {
                1 + ((self.game.tick + id) / 2 % 2) as usize
            } else {
                0
            };
            let s = if e.kind == Siege && e.p == 0 && self.game.players[0].age < 3 {
                900
            } else {
                sprite(e.p, e.kind) + f
            };
            let alpha = if e.progress < 1. {
                145
            } else if !owned && self.seen[tile(e.x, e.y)] < 2 {
                132
            } else {
                256
            };
            c.sprite(s, x, y, z, e.flip, alpha);
            let top = y - (c.images[s].ay as f32 * z) as i32 - 9;
            if owned && (selected || hover == Some(id) || e.hp < e.max_hp || !unit) {
                let w = if unit { 34 } else { 68 };
                let ratio = if e.progress < 1. {
                    e.progress
                } else {
                    e.hp as f32 / e.max_hp.max(1) as f32
                };
                c.rect((x - w / 2 - 1, top - 1, w + 2, 6), INK);
                c.rect(
                    (x - w / 2, top, (w as f32 * ratio) as i32, 4),
                    if e.progress < 1. { GOLD } else { team },
                );
            }
            if e.stun > 0 || e.carrying || e.upgraded {
                c.oval(
                    x,
                    top - 7,
                    4,
                    4,
                    if e.stun > 0 { RED } else { GOLD },
                    255,
                    false,
                )
            }
            if strike && military(e.kind) {
                let dir = if e.flip { -1 } else { 1 };
                for n in 0..3 {
                    let off = (self.game.tick - e.hit) as i32 * 4 + n * 2;
                    c.line(
                        (x + dir * 12, y - 16),
                        (x + dir * (14 + off), y - 22 + 5 * n),
                        0xffdd8e,
                    )
                }
            }
        }
        if let Some((x, y, t, col)) = self.mark {
            let r = ((self.elapsed - t) * 52.) as i32;
            if r < 48 {
                let (a, b) = self.project(x, y);
                c.oval(a, b, r + 5, (r + 5) / 2, col, (255 - r * 5) as u32, true)
            }
        }
        if let Some(start) = self.drag {
            let r = rect(start, self.pos);
            c.shade(r, SEA, 40);
            c.border(r, PAPER)
        }
        if let Some(a) = self.cursor {
            if (60..550).contains(&self.pos.1) {
                match a {
                    Build(k) => c.sprite(
                        sprite(self.me, k),
                        self.pos.0,
                        self.pos.1,
                        self.zoom,
                        false,
                        166,
                    ),
                    Power => {
                        let r = ([4.5, 5.5, 3.5, 5.5, 5., 6.][self.me] * 46.7 * z) as i32;
                        c.oval(self.pos.0, self.pos.1, r, r / 2, GOLD, 33, false);
                        c.oval(self.pos.0, self.pos.1, r, r / 2, GOLD, 204, true)
                    }
                    _ => c.oval(self.pos.0, self.pos.1, 14, 8, RED, 255, true),
                }
            }
        }
        if let Some(id) = hover {
            let e = &self.game.entities[id as usize];
            self.hint = format!(
                "{}   /   {}   /   {}",
                if e.p < 6 { NAMES[e.p] } else { "Wild" },
                label(e.kind),
                if e.p < 6 {
                    format!("{} HP", e.hp)
                } else if matches!(e.kind, Relic | Post) {
                    "Right-click with a monk or trader".into()
                } else {
                    format!("{} left", e.hp)
                }
            )
        }
    }
    pub(super) fn mini(&self, c: &mut Canvas) {
        c.rect((13, 566, 184, 138), 0x243946);
        for j in 0..80 {
            for i in 0..80 {
                let state = self.seen[j * 80 + i];
                if state != 0 {
                    c.rect(
                        (
                            13 + (i * 184 / 80) as i32,
                            566 + (j * 138 / 80) as i32,
                            3,
                            2,
                        ),
                        if state == 2 { 0x69804a } else { 0x415540 },
                    )
                }
            }
        }
        let point = |x: f32, y: f32| (13 + (x * 2.3) as i32, 566 + (y * 1.725) as i32);
        for e in &self.game.entities {
            if !self.visible(e) {
                continue;
            }
            let (x, y) = point(e.x, e.y);
            let r = if e.kind == Keep { 3 } else { 1 };
            let col = if e.p < 6 {
                COLORS[e.p]
            } else {
                match e.kind {
                    Wood => 0x314531,
                    Food => 0xba6641,
                    Gold => GOLD,
                    _ => PAPER,
                }
            };
            if e.kind == Keep {
                c.border((x - 4, y - 4, 9, 9), PAPER)
            }
            c.rect((x - r, y - r, 2 * r + 1, 2 * r + 1), col);
        }
        let corners = [(0, 60), (1280, 60), (1280, 550), (0, 550)].map(|a| {
            let (x, y) = self.unproject(a);
            point(x.clamp(0., 80.), y.clamp(0., 80.))
        });
        for i in 0..4 {
            c.line(corners[i], corners[(i + 1) % 4], PAPER)
        }
        c.border((12, 565, 186, 140), GOLD);
    }
}
