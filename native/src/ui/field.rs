use super::*;
#[path = "combat_fx.rs"]
mod combat_fx;

pub(super) struct Ground {
    tile: Vec<Texel>,
    soil: Vec<Texel>,
    bend: Vec<f32>,
    // The terrain is immutable. Reuse the last view between camera moves
    // unless the visibility mask changed. All entities are painted later.
    view: Option<(f32, f32, f32, bool)>,
    visibility: Vec<u8>,
    background: Vec<u32>,
}
impl Ground {
    pub(super) fn new() -> Self {
        let mut seed = 1234567u32;
        let mut rand = || {
            seed = seed.wrapping_mul(1664525).wrapping_add(1013904223);
            seed >> 24
        };
        // Seamless broad areas of pasture, fine straw and low scrub. Bake the
        // textures once so map panning doesn't have to evaluate layered noise.
        let mut field = vec![0f32; 512 * 512];
        let smooth = |t: f32| t * t * (3. - 2. * t);
        for (size, weight) in [
            (128, 0.25),
            (64, 0.17),
            (16, 0.155),
            (8, 0.125),
            (4, 0.13),
            (2, 0.10),
            (1, 0.07),
        ] {
            let n = 512 / size;
            let data = (0..n * n).map(|_| rand() as f32).collect::<Vec<_>>();
            for j in 0..512 {
                let b = smooth((j % size) as f32 / size as f32);
                for i in 0..512 {
                    let (x, y) = (i / size, j / size);
                    let a = smooth((i % size) as f32 / size as f32);
                    let l = |y: usize| data[y * n + x] * (1. - a) + data[y * n + (x + 1) % n] * a;
                    field[j * 512 + i] += weight * ((1. - b) * l(y) + b * l((y + 1) % n));
                }
            }
        }
        let mut tile = Vec::with_capacity(field.len());
        let mut soil = Vec::with_capacity(field.len());
        for t in field {
            let value = (1.52 * (t - 128.) + 127.).clamp(0., 255.) as u32;
            let grass = if value < 128 {
                blend(0x3a511b, 0x888937, 2 * value)
            } else {
                blend(0x888937, 0xd5b564, 2 * (value - 128))
            };
            tile.push(grass);
            soil.push(blend(0x875938, 0xf0cca1, (value * 4 + rand()) / 5));
        }
        // Small groups of blades lean in the wind, punctuated with daisies.
        let index = |x: usize, y: usize| (y & 511) * 512 + (x & 511);
        for _ in 0..2250 {
            let cx = (rand() * 2) as usize;
            let cy = (rand() * 2) as usize;
            let blossom = rand() < 5;
            for _ in 0..5 {
                let x = cx + (rand() % 13) as usize;
                let y = cy + (rand() % 9) as usize;
                let h = (rand() % 4 + 2) as usize;
                for j in 0..h {
                    let k = index(x + j / 3, y + j);
                    let color = match j {
                        0 if blossom => 0xffefbd,
                        0 | 1 => 0xe5cc76,
                        _ => 0x35431b,
                    };
                    tile[k] = blend(tile[k], color, if blossom && j == 0 { 211 } else { 77 });
                }
            }
        }
        for _ in 0..450 {
            let x = (2 * rand()) as usize;
            let y = (2 * rand()) as usize;
            for j in 0..(1 + rand() % 3) as usize {
                let k = index(x + j, y);
                let l = index(x + j, y + 1);
                soil[k] = blend(soil[k], 0xffe7b1, 158);
                soil[l] = blend(soil[l], 0x503822, 117);
            }
        }
        // Roads have gentle changes of course plus irregular verges.
        let bend = (0..4096)
            .map(|i| {
                let t = i as f32 * std::f32::consts::TAU / 4096.;
                (t * 5.).sin() * 0.36 + (t * 13.).sin() * 0.11 + (t * 31.).cos() * 0.038
            })
            .collect();
        // The ground has twice as many samples along its vertical axis.
        // Filter adjacent rows before minification to keep small highlights
        // from blinking whenever a slow pan crosses a texture row.
        let filter = |pixels: Vec<u32>| {
            pixels
                .iter()
                .enumerate()
                .map(|(i, &p)| {
                    Texel::from_rgb(p).mix(Texel::from_rgb(pixels[(i + 512) % pixels.len()]), 128)
                })
                .collect()
        };
        Self {
            tile: filter(tile),
            soil: filter(soil),
            bend,
            view: None,
            visibility: Vec::new(),
            background: Vec::new(),
        }
    }
    #[inline]
    fn pasture(&self, x: f32, y: f32, u: f32, v: f32) -> u32 {
        let iu = u.floor() as i32;
        let iv = v.floor() as i32;
        let du = ((u - iu as f32) * 256.) as u64;
        let dv = ((v - iv as f32) * 256.) as u64;
        let sample = |data: &[Texel]| {
            let row = |j: i32| {
                let k = ((j & 511) * 512) as usize;
                data[k + (iu & 511) as usize].mix(data[k + ((iu + 1) & 511) as usize], du)
            };
            row(iv).mix(row(iv + 1), dv).rgb()
        };
        let col = sample(&self.tile);
        let a = x - 40.;
        let b = y - 40.;
        let base = a.abs().min(b.abs()).min((a.abs() - b.abs()).abs() * 0.72);
        if base > 1.53 {
            return col;
        }
        let wave = |i: i32| self.bend[(i & 4095) as usize];
        let grain = (col >> 16) as f32 - 134.;
        let road = (a + wave((y * 47.) as i32))
            .abs()
            .min((b + wave((x * 47.) as i32)).abs())
            .min((u / 46.67 + wave(iv)).abs())
            .min((v / 48.08 - 56.57 + wave(iu)).abs());
        let d = road + grain * 0.0028;
        let verge = ((0.65 - d) * 629.).clamp(0., 216.) - (1. - road * 7.).max(0.) * 52.;
        let rut = (1. - (road + grain * 0.0006 - 0.26).abs() * 9.).clamp(0., 1.);
        let dirt = blend(sample(&self.soil), 0xf1d2a5, (rut * 127.) as u32);
        blend(col, dirt, verge as u32)
    }
}
fn tile(x: f32, y: f32) -> usize {
    (y.clamp(0., 79.99) as usize) * 80 + (x.clamp(0., 79.99) as usize)
}
impl App {
    pub(super) fn project_f32(&self, x: f32, y: f32) -> (f32, f32) {
        let (a, b) = (x - self.cam.0, y - self.cam.1);
        (
            640. + (a - b) * 33. * self.zoom,
            310. + (a + b) * 17. * self.zoom,
        )
    }
    pub(super) fn project(&self, x: f32, y: f32) -> (i32, i32) {
        let (u, v) = self.project_f32(x, y);
        (u.round() as i32, v.round() as i32)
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
            if e.p >= 6 || e.hp <= 0 || e.sheltered || self.game.players[e.p].team != team {
                continue;
            }
            let r = match e.kind {
                Scout if e.p == 2 => 18,
                Keep | Scout | Castle => 15,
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
    pub(super) fn visible(&self, e: &Entity) -> bool {
        e.hp > 0
            && !e.sheltered
            && (e.p == self.me
                || self.seen[tile(e.x, e.y)] == 2
                || e.p >= 6 && self.seen[tile(e.x, e.y)] == 1)
    }
    fn world_position(&self, e: &Entity) -> (f32, f32) {
        if !troop(e.kind) {
            return (e.x, e.y);
        }
        let (x, y) = self
            .previous
            .get(e.id as usize)
            .copied()
            .unwrap_or((e.x, e.y));
        (x + (e.x - x) * self.phase, y + (e.y - y) * self.phase)
    }
    pub(super) fn hit(&self) -> Option<u32> {
        let mut best = (1.01f32, None);
        let mut plot = None;
        let pt = self.unproject(self.pos);
        for e in &self.game.entities {
            if !self.visible(e) {
                continue;
            }
            if e.kind == Farm {
                if (pt.0 - e.x).abs() <= 1. && (pt.1 - e.y).abs() <= 1. {
                    plot = Some(e.id)
                }
                continue;
            }
            let (u, v) = self.world_position(e);
            let (x, y) = self.project(u, v);
            let (w, h) = match e.kind {
                Wood => (22., 58.),
                Food | Gold | Stone => (25., 29.),
                Deer if e.hunted => (20., 17.),
                Deer => (20., 39.),
                Gate | StoneGate => (25., 54.),
                Wall | Palisade => (21., 39.),
                Castle | Monument => (85., 146.),
                University => (75., 134.),
                Relic => (19., 49.),
                Tower => (28., 83.),
                House | Mine | Lumber | Mill | Post => (31., 56.),
                Rider | Scout => (23., 40.),
                Siege | Trader => (23., 32.),
                Keep => (75., 141.),
                Monastery | School => (63., 120.),
                k if troop(k) => (14., 28.),
                _ => (67., 100.),
            };
            let dx = (self.pos.0 - x) as f32 / self.zoom;
            let dy = (self.pos.1 - y) as f32 / self.zoom;
            let score = (dx / w).powi(2) + ((dy + h * 0.4) / (h * 0.65)).powi(2);
            if score < best.0 {
                best = (score, Some(e.id))
            }
        }
        best.1.or(plot)
    }
    fn grass(&mut self, c: &mut Canvas, clean: bool) {
        let (ox, oy) = self.project_f32(0., 0.);
        let key = Some((ox, oy, self.zoom, clean));
        let rows = if clean { 0..H } else { 58..552 };
        let span = (rows.start * W) as usize..(rows.end * W) as usize;
        if self.terrain.view == key && self.terrain.visibility == self.seen {
            c.pixels[span].copy_from_slice(&self.terrain.background);
        } else {
            self.paint_terrain(c, rows, ox, oy);
            self.terrain.view = key;
            self.terrain.visibility.clear();
            self.terrain.visibility.extend_from_slice(&self.seen);
            self.terrain.background.clear();
            self.terrain.background.extend_from_slice(&c.pixels[span]);
        }
        for &(x, y) in &self.landmarks {
            let (a, b) = self.project(x, y);
            if self.seen[tile(x, y)] != 0 {
                // Feet, hooves and cart wheels wear away grass around the gate.
                for r in [112., 94., 76., 58.] {
                    c.oval(
                        a,
                        b,
                        (r * self.zoom) as i32,
                        (r * 0.49 * self.zoom) as i32,
                        0xbe955e,
                        33,
                        false,
                    );
                }
            }
        }
    }
    fn paint_terrain(&self, c: &mut Canvas, rows: std::ops::Range<i32>, ox: f32, oy: f32) {
        let inv = 1. / self.zoom;
        for j in rows {
            let yy = (j as f32 + 0.5 - oy) * inv;
            let by = yy / 34.;
            for i in 0..W {
                let xx = (i as f32 + 0.5 - ox) * inv;
                let bx = xx / 66.;
                let (x, y) = (by + bx, by - bx);
                let n = if x >= 0. && x < 80. && y >= 0. && y < 80. {
                    self.seen[(y as usize) * 80 + x as usize]
                } else {
                    0
                };
                let mut col = 0x0e202b;
                if n > 0 {
                    col = self.terrain.pasture(x, y, xx, yy * 2.);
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
    }
    pub(super) fn field(&mut self, c: &mut Canvas) {
        self.paint_field(c, false)
    }
    pub(super) fn clean_field(&mut self, c: &mut Canvas) {
        self.paint_field(c, true)
    }
    fn paint_field(&mut self, c: &mut Canvas, clean: bool) {
        self.grass(c, clean);
        let mut sprites = vec![];
        // The same silhouette connects straight runs of either wall material.
        // Collect visible segments once, instead of rescanning the army per tile.
        let mut barriers = [false; 6400];
        let z = self.zoom;
        for e in &self.game.entities {
            if e.kind != Farm && self.visible(e) {
                if matches!(e.kind, Palisade | Wall | Gate | StoneGate) {
                    barriers[tile(e.x, e.y)] = true;
                }
                let (u, v) = self.world_position(e);
                let at = self.project_f32(u, v);
                if (-200. ..=W as f32 + 200.).contains(&at.0)
                    && (-100. ..=H as f32 + 330.).contains(&at.1)
                {
                    sprites.push((u + v, u - v, e.id, at))
                }
            }
        }
        // Sort on the ground plane. Screen-space ties otherwise change order
        // whenever the camera crosses a pixel and make overlapping walls pop.
        sprites.sort_unstable_by(|a, b| {
            a.0.total_cmp(&b.0)
                .then_with(|| a.1.total_cmp(&b.1))
                .then_with(|| a.2.cmp(&b.2))
        });
        let hover = if !clean && self.page == Page::Play && (60..550).contains(&self.pos.1) {
            self.hit()
        } else {
            None
        };
        self.farmland(c, clean, hover);
        let vertical = |x: f32, y: f32| {
            let count = |dx: f32, dy: f32| {
                [1., -1.]
                    .iter()
                    .filter(|&&d| {
                        let a = x + d * dx;
                        let b = y + d * dy;
                        (0.0..80.).contains(&a) && (0.0..80.).contains(&b) && barriers[tile(a, b)]
                    })
                    .count()
            };
            count(0., 1.) > count(1., 0.)
        };
        for (_, _, id, at) in sprites {
            let (x, y) = (at.0.round() as i32, at.1.round() as i32);
            let e = &self.game.entities[id as usize];
            let owned = e.p < 6;
            let selected = !clean && self.selected.contains(&id);
            let team = if owned { c.player_color(e.p) } else { GOLD };
            let unit = troop(e.kind);
            let radius = if unit {
                16.
            } else if matches!(
                e.kind,
                Keep | Barracks
                    | Workshop
                    | School
                    | Stable
                    | Market
                    | Monastery
                    | Range
                    | Castle
                    | Blacksmith
                    | University
                    | Monument
            ) {
                64.
            } else {
                25.
            };
            let rx = (radius * z) as i32;
            // Contact and cast shadows are already part of the sprite.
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
            let (f, dx, dy) = self.battle_pose(e);
            let barrier = matches!(e.kind, Palisade | Wall | Gate | StoneGate);
            let flip = if barrier {
                vertical(e.x, e.y)
            } else if e.kind == Deer {
                id % 2 == 1
            } else {
                unit && e.flip
            };
            let s = if let Some(v) = e.variant {
                specialist_sprite(e.p, v) + f
            } else if e.kind == Deer && e.hunted {
                1366
            } else if e.kind == Deer && id % 3 == 0 {
                1367
            } else if e.kind == Wood {
                910 + (id as usize % 12)
            } else if e.kind == Siege && e.p == 0 && self.game.players[0].age < 3 {
                900
            } else if f == 4 {
                let recovery = 1200 + e.p * 8 + e.kind as usize;
                if c.images.get(recovery).is_some_and(|image| image.w > 0) {
                    recovery
                } else {
                    sprite(e.p, e.kind)
                }
            } else {
                sprite(e.p, e.kind) + f
            };
            if unit {
                c.sprite(s, x + dx, y + dy, z, flip, 256);
                self.support_fx(c, e, x, y);
            } else {
                let alpha = if !owned && self.seen[tile(e.x, e.y)] < 2 {
                    132
                } else {
                    256
                };
                let level = c.world_sprite(s, at, z, e.progress, alpha, flip);
                if e.progress < 1. {
                    self.scaffold(c, x, y, level, rx);
                } else if owned && e.hp * 2 < e.max_hp {
                    self.fire(c, e, x, y, c.images[s].ay.round() as i32);
                }
                if e.kind == Blacksmith && e.progress >= 1. {
                    // Wisps from the forge move with the simulation clock.
                    for n in 0..4 {
                        let t = ((self.game.tick % 80) as f32 + self.phase + n as f32 * 20.) % 80.
                            / 80.;
                        c.oval(
                            x + ((29. + t * 7.) * z) as i32,
                            y - ((85. + t * 23.) * z) as i32,
                            ((3. + t * 5.) * z) as i32,
                            ((2. + t * 4.) * z) as i32,
                            0xffddb2,
                            (89. * (1. - t)) as u32,
                            false,
                        );
                    }
                }
            }
            if clean {
                continue;
            }
            let health_sprite = if let Some(v) = e.variant {
                specialist_sprite(e.p, v)
            } else if unit && s != 900 {
                sprite(e.p, e.kind)
            } else {
                s
            };
            let top = (at.1 - c.images[health_sprite].ay * z).round() as i32 - 9;
            if owned
                && (selected
                    || hover == Some(id)
                    || e.hp < e.max_hp
                    || (!unit && !barrier && e.kind != Farm))
            {
                let w = if unit || barrier || e.kind == Farm {
                    34
                } else {
                    68
                };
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
                if e.progress >= 1. {
                    c.rect(
                        (x - w / 2, top, (w as f32 * ratio) as i32, 1),
                        blend(team, PAPER, 105),
                    );
                }
            }
            if e.kind == Keep && e.p == self.me && e.garrison > 0 {
                for i in 0..7 {
                    let r = (x - 32 + 9 * i, top - 11, 8, 8);
                    c.rect(r, if i < e.garrison as i32 { SEA } else { PANEL });
                    c.border(r, INK);
                }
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
        }
        self.battle_fx(c);
        if clean {
            return;
        }
        if let Some((x, y, t, col)) = self.mark {
            let r = ((self.elapsed - t) * 52.) as i32;
            if r < 48 {
                let (a, b) = self.project(x, y);
                c.oval(a, b, r + 5, (r + 5) / 2, col, (255 - r * 5) as u32, true)
            }
        }
        if let Some(start) = self.drag.filter(|_| self.cursor.is_none()) {
            let r = rect(start, self.pos);
            c.shade(r, SEA, 40);
            c.border(r, PAPER)
        }
        if let Some(a) = self.cursor {
            if (60..550).contains(&self.pos.1) {
                match a {
                    Build(Farm) => self.farm_ghost(c, hover),
                    Build(k @ (Palisade | Wall)) => {
                        let (x, y) = self.unproject(self.drag.unwrap_or(self.pos));
                        let (u, v) = self.unproject(self.pos);
                        let tiles = wall_tiles(x, y, u, v);
                        let cost = self.wall_cost(k, &tiles);
                        for (i, &(a, b)) in tiles.iter().enumerate() {
                            if self.has_barrier(a, b) {
                                continue;
                            }
                            let (px, py) = self.project(a, b);
                            let prev = tiles.get(i.saturating_sub(1));
                            let next = tiles.get(i + 1);
                            let flip = next.or(prev).is_some_and(|&(_, ty)| ty != b);
                            let hidden = self.seen[tile(a, b)] != 2;
                            if hidden || !cost.1 || !self.game.free_site(k, a, b, None) {
                                c.oval(px, py, (30. * z) as i32, (15. * z) as i32, RED, 170, false);
                            }
                            c.world_sprite(
                                sprite(self.me, k),
                                self.project_f32(a, b),
                                z,
                                1.,
                                180,
                                flip,
                            );
                        }
                    }
                    Build(k) => {
                        let point = self.unproject(self.pos);
                        let (u, v) = self.build_target(k, point, hover);
                        let site = if self.seen[tile(point.0, point.1)] == 2 {
                            self.game.preview_site(k, u, v)
                        } else {
                            None
                        };
                        let (ax, ay) = site.unwrap_or((u.floor() + 0.5, v.floor() + 0.5));
                        let (px, py) = self.project(ax, ay);
                        let flip = matches!(k, Gate | StoneGate) && vertical(ax, ay);
                        let color = if site.is_some() { SEA } else { RED };
                        c.oval(
                            px,
                            py,
                            (35. * z) as i32,
                            (18. * z) as i32,
                            color,
                            190,
                            false,
                        );
                        c.world_sprite(
                            sprite(self.me, k),
                            self.project_f32(ax, ay),
                            z,
                            1.,
                            166,
                            flip,
                        );
                    }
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
                e.variant
                    .map_or(self.unit_label(e.p, e.kind), Variant::name),
                if e.p == self.me && e.kind == Keep && e.hp < e.max_hp {
                    format!("{} / 7 inside   /   Right-click to shelter   /   Shift + right-click to repair",e.garrison)
                } else if e.p == self.me && e.kind == Keep {
                    format!(
                        "{} / 7 inside   /   Right-click with villagers to shelter",
                        e.garrison
                    )
                } else if e.p == self.me && e.kind == Farm {
                    "Right-click with a villager to harvest".into()
                } else if e.p < 6 {
                    format!("{} HP", e.hp)
                } else if e.kind == Deer {
                    format!(
                        "{} food   /   Right-click with a villager to {}",
                        e.hp,
                        if e.hunted { "gather" } else { "hunt" }
                    )
                } else if e.kind == Stone {
                    format!("{} stone   /   Right-click with villagers to mine", e.hp)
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
                c.player_color(e.p)
            } else {
                match e.kind {
                    Wood => 0x314531,
                    Food => 0xba6641,
                    Stone => 0xaab7c9,
                    Deer => 0xffcf8e,
                    Gold => GOLD,
                    _ => PAPER,
                }
            };
            if e.kind == Keep {
                c.border((x - 4, y - 4, 9, 9), PAPER)
            } else if e.p < 6 {
                // Contrast outline so navy is visible on dark terrain and
                // lime stays distinct from nearby trees.
                c.border(
                    (x - 2, y - 2, 5, 5),
                    if self.swatches[e.p] == 1 { PAPER } else { INK },
                );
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

// Headless art check. Render from the actual native atlas on the battlefield
// surface, at playable scale, so accents can be reviewed across all six clans.
impl App {
    pub(crate) fn review_armies(&self, c: &mut Canvas) {
        c.set_swatches(self.swatches);
        c.rect((0, 0, W, H), INK);
        c.text(26, 46, "Age of Mook", 32, GOLD, 2);
        c.text(1060, 42, "CLAN COLORS", 17, SOFT, 1);
        for (p, name) in NAMES.iter().enumerate() {
            let (x, y) = (24 + 415 * (p as i32 % 3), 72 + 318 * (p as i32 / 3));
            let tint = c.player_color(p);
            c.rect((x, y, 401, 303), PANEL);
            c.rect((x + 17, y + 14, 20, 20), tint);
            c.border((x + 17, y + 14, 20, 20), PAPER);
            c.text(x + 50, y + 33, name, 23, PAPER, 2);
            let label = COLOR_NAMES[self.swatches[p]];
            c.text(
                x + 382 - Canvas::width(label, 16, 1),
                y + 31,
                label,
                16,
                SOFT,
                1,
            );
            for j in 48..303 {
                for i in 0..401 {
                    let u = ((i + x) & 511) as usize;
                    let v = ((2 * j + y) & 511) as usize;
                    let base = self.terrain.tile[512 * v + u].rgb();
                    c.pixels[((j + y) * W + i + x) as usize] = base;
                }
            }
            for (id, tx, ty, size) in [
                (911, 49, 130, 1.05),
                (914, 94, 136, 1.),
                (910, 75, 149, 1.23),
                (913, 353, 124, 1.07),
                (912, 313, 136, 1.1),
            ] {
                c.sprite(id, x + tx, y + ty, size, false, 256);
            }
            let mut place = |k, dx, dy, z| c.sprite(sprite(p, k), x + dx, y + dy, z, false, 256);
            place(Keep, 136, 195, 1.04);
            place(House, 293, 149, 1.12);
            place(Worker, 356, 195, 1.23);
            place(Siege, 264, 206, if p == 5 { 0.93 } else { 1.16 });
            place(Spear, 58, 275, 1.39);
            place(Archer, 125, 275, 1.39);
            place(Rider, 205, 275, 1.33);
            place(Monk, 280, 275, 1.33);
            place(Trader, 348, 275, 1.33);
            c.border((x, y, 401, 303), BORDER);
        }
    }
}
