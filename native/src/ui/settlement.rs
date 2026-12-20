//! World-space dirt and cuttings. These are decals, never collisions or
//! movement bonuses. Resolve the very short building links only on a change
//! to visible sites, independently of pan, zoom and unit motion.
use super::*;

#[derive(Clone, Copy, PartialEq, Debug)]
struct Site {
    id: u32,
    owner: usize,
    kind: Kind,
    at: (f32, f32),
    stage: u8,
}

const BUILT: u8 = 12;
const SPENT: u8 = 4;
const REACH: f32 = 8.;

#[derive(Default)]
pub(super) struct Wear {
    // A spent node remains in the simulation with zero HP. Remember what
    // was seen, never sample remaining reserves in explored fog.
    nodes: Vec<u8>,
    sites: Vec<Site>,
    pending: Vec<Site>,
    links: Vec<(Site, Site)>,
}

pub(super) fn harvestable(e: &Entity) -> bool {
    e.p == NEUTRAL && matches!(e.kind, Wood | Gold | Stone)
}

fn distance2(a: (f32, f32), b: (f32, f32)) -> f32 {
    (a.0 - b.0).powi(2) + (a.1 - b.1).powi(2)
}

impl Wear {
    pub(super) fn remembered(&self, id: u32) -> bool {
        matches!(self.nodes.get(id as usize), Some(1..=3))
    }
    pub(super) fn update(&mut self, entities: &[Entity], seen: &[u8]) -> bool {
        self.pending.clear();
        self.nodes.resize(entities.len(), 0);
        for e in entities {
            if e.kind.unit() {
                continue;
            }
            let visibility = seen[tile(e.x, e.y)];
            let stage = if harvestable(e) {
                let memory = &mut self.nodes[e.id as usize];
                match visibility {
                    0 => *memory = 0,
                    2 => {
                        *memory = if e.hp <= 0 {
                            SPENT
                        } else if e.hp == e.max_hp {
                            1
                        } else if e.hp * 2 > e.max_hp {
                            2
                        } else {
                            3
                        }
                    }
                    _ => {}
                }
                if *memory < 2 {
                    continue;
                }
                *memory
            } else if visibility == 2
                && e.hp > 0
                && e.p < NEUTRAL
                && e.kind.structure()
                && !matches!(e.kind, Farm | Gate | StoneGate)
            {
                if e.kind.barrier() {
                    0
                } else {
                    (e.progress.clamp(0., 1.) * BUILT as f32) as u8
                }
            } else {
                continue;
            };
            self.pending.push(Site {
                id: e.id,
                owner: e.p,
                kind: e.kind,
                at: (e.x, e.y),
                stage,
            });
        }
        if self.pending == self.sites {
            return false;
        }
        std::mem::swap(&mut self.pending, &mut self.sites);
        self.relink();
        true
    }

    fn relink(&mut self) {
        self.links.clear();
        let mut walls = [false; 6400];
        for s in &self.sites {
            if s.kind.barrier() {
                walls[tile(s.at.0, s.at.1)] = true;
            }
        }
        // Each new site has at most one approach. Insertion order is entity
        // ID order, so adding an outpost never redirects older approaches.
        let mut older: Vec<Site> = Vec::new();
        for &s in &self.sites {
            if s.owner == NEUTRAL || s.kind.barrier() {
                continue;
            }
            let mut best = None;
            let mut limit = REACH * REACH;
            for candidate in &older {
                if candidate.owner != s.owner {
                    continue;
                }
                let d = distance2(candidate.at, s.at);
                if d <= 0. || d > limit || (d == limit && best.is_some()) {
                    continue;
                }
                let steps = (d.sqrt() * 4.).ceil() as i32;
                if (1..steps).any(|i| {
                    let t = i as f32 / steps as f32;
                    let (x, y) = path_point(s, candidate.at, t);
                    walls[tile(x, y)]
                }) {
                    continue;
                }
                best = Some(*candidate);
                limit = d;
            }
            if let Some(parent) = best {
                self.links.push((s, parent));
            }
            if s.stage == BUILT {
                older.push(s);
            }
        }
    }
}

// A shallow bend rather than a ruler-straight line. The two endpoints
// coincide with the building feet for every construction stage.
fn path_point(site: Site, end: (f32, f32), t: f32) -> (f32, f32) {
    let (x, y) = site.at;
    let (dx, dy) = (end.0 - x, end.1 - y);
    let bend = if site.id % 2 == 0 { 0.14 } else { -0.14 } * t * (1. - t);
    (x + dx * t - dy * bend, y + dy * t + dx * bend)
}

impl App {
    pub(super) fn paint_wear(&self, c: &mut Canvas, origin: (f32, f32)) {
        let wear = &self.terrain.wear;
        for &(site, parent) in &wear.links {
            let strength = 0.18 + 0.82 * site.stage as f32 / BUILT as f32;
            self.worn_soil(c, origin, site, parent.at, 0.46, 228. * strength);
        }
        for &s in &wear.sites {
            if s.kind.barrier() {
                continue;
            }
            if s.owner < NEUTRAL {
                let level = s.stage as f32 / BUILT as f32;
                self.worn_soil(
                    c,
                    origin,
                    s,
                    s.at,
                    s.kind.radius() + 0.44 + level * 0.12,
                    97. + level * 85.,
                );
            } else {
                let radius = if s.kind == Wood { 0.63 } else { 0.91 };
                self.worn_soil(c, origin, s, s.at, radius, 49. * s.stage as f32);
            }
        }
        for &s in &wear.sites {
            if s.owner == NEUTRAL {
                self.tailings(c, s);
            }
        }
    }

    // Inverse sample each affected pixel on the same plane as pasture. Grain
    // perturbs both the verge and the pale paired ruts, never the anchor.
    fn worn_soil(
        &self,
        c: &mut Canvas,
        origin: (f32, f32),
        s: Site,
        end: (f32, f32),
        radius: f32,
        strength: f32,
    ) {
        let (ax, ay) = self.project_f32(s.at.0, s.at.1);
        let (bx, by) = self.project_f32(end.0, end.1);
        let (dx, dy) = (end.0 - s.at.0, end.1 - s.at.1);
        let len2 = dx * dx + dy * dy;
        let path = len2 > 0.;
        let pad = radius + (if path { 0.49 } else { 0.24 });
        let (rx, ry) = (pad * 46.67 * self.zoom, pad * 24.05 * self.zoom);
        let left = (ax.min(bx) - rx).max(0.) as i32;
        let right = (ax.max(bx) + rx + 1.).min(W as f32) as i32;
        let top = (ay.min(by) - ry).max(0.) as i32;
        let bottom = (ay.max(by) + ry + 1.).min(H as f32) as i32;
        if left >= right || top >= bottom {
            return;
        }
        let inv = 1. / self.zoom;
        for row in top..bottom {
            let v = (row as f32 + 0.5 - origin.1) * inv;
            let by = v / 34.;
            for col in left..right {
                let u = (col as f32 + 0.5 - origin.0) * inv;
                let (x, y) = (by + u / 66., by - u / 66.);
                if !(0.0..80.).contains(&x) || !(0.0..80.).contains(&y) {
                    continue;
                }
                let visibility = self.seen[tile(x, y)];
                if visibility == 0 || visibility == 1 && s.owner < NEUTRAL {
                    continue;
                }
                let center = if path {
                    let t = (((x - s.at.0) * dx + (y - s.at.1) * dy) / len2).clamp(0., 1.);
                    path_point(s, end, t)
                } else {
                    s.at
                };
                let d2 = distance2((x, y), center);
                if d2 > (radius + 0.2).powi(2) {
                    continue;
                }
                let mut dirt = Ground::sample(&self.terrain.soil, u, 2. * v);
                let grain = (dirt >> 16) as f32 - 187.;
                let distance = d2.sqrt();
                let mut cover = ((radius - distance + grain * 0.0031)
                    / if path { 0.25 } else { 0.42 })
                .clamp(0., 1.);
                if path {
                    let rut = (1. - (distance + grain * 0.0006 - 0.185).abs() * 12.).max(0.);
                    dirt = blend(dirt, 0xf1d4ac, (rut * 118.) as u32);
                    cover *= 0.78 + distance.min(0.15) * 1.44;
                } else {
                    dirt = blend(dirt, 0x694321, 34);
                }
                if visibility == 1 {
                    dirt = blend(dirt, 0x091729, 144);
                }
                let px = &mut c.pixels[(row * W + col) as usize];
                *px = blend(*px, dirt, (strength * cover) as u32);
            }
        }
    }

    fn tailings(&self, c: &mut Canvas, site: Site) {
        let (a, b) = self.project_f32(site.at.0, site.at.1);
        let z = self.zoom;
        if a < -42. * z || a > W as f32 + 42. * z || b < -24. * z || b > H as f32 + 24. * z {
            return;
        }
        // Subpixel edges keep these tiny details in place during slow pans.
        let mut dab = |x: f32, y: f32, rx: f32, ry: f32, tint: u32, opacity: u32| {
            let (x, y) = (a + x * z, b + y * z);
            let (w, h) = (rx * z, ry * z);
            for j in ((y - h - 1.).max(0.) as i32)..((y + h + 1.).min(H as f32) as i32) {
                for i in ((x - w - 1.).max(0.) as i32)..((x + w + 1.).min(W as f32) as i32) {
                    let d = ((i as f32 + 0.5 - x) / w).powi(2) + ((j as f32 + 0.5 - y) / h).powi(2);
                    let strength = ((1. - d) * w.min(h) * 0.5 + 0.5).clamp(0., 1.);
                    if strength <= 0. {
                        continue;
                    }
                    let (u, v) = self.unproject((i, j));
                    let col = match self.seen[tile(u, v)] {
                        2 => tint,
                        1 => blend(tint, 0x091729, 144),
                        _ => continue,
                    };
                    let px = &mut c.pixels[(j * W + i) as usize];
                    *px = blend(*px, col, (strength * opacity as f32) as u32);
                }
            }
        };
        let wood = site.kind == Wood;
        let spent = site.stage == SPENT;
        if spent {
            if wood {
                dab(2., 2., 13., 5., 0x2f210f, 132);
                dab(0., 0., 9., 4., 0x3d2413, 255);
                dab(0., -3., 8., 5., 0x684123, 255);
                dab(-4., -3., 2., 4., 0x906038, 225);
                dab(0., -6., 8., 4., 0x492a13, 255);
                dab(0., -6., 6., 3., 0xffcf81, 254);
                dab(0., -6., 3.8, 1.8, 0xa46d32, 233);
                dab(0., -6., 2., 1., 0xf7c174, 255);
            } else {
                dab(0., 1., 22., 10., 0xe4c792, 178);
                dab(0., -1., 22., 10., 0x523921, 191);
                dab(0., 1., 19., 8., 0x826449, 214);
                dab(-3., 0., 12., 5., 0x3d3130, 160);
            }
        }
        // Fixed chip locations make extraction progressive with no flicker.
        for i in 0..(site.stage as u32 * 3) {
            let h = site.id.wrapping_mul(839).wrapping_add(i * 107);
            let angle = (h % 19) as f32 * std::f32::consts::TAU / 19.;
            let r = if wood { 11. } else { 19. } + (h % 12) as f32;
            let (x, y) = (angle.cos() * r, angle.sin() * r * 0.48);
            if wood {
                dab(x + 0.5, y + 1., 2.4, 1.1, 0x3a2514, 184);
                dab(x, y, 2., 0.9, 0xf2cb88, 243);
            } else {
                let size = 1.7 + (i % 4) as f32 * 0.77;
                dab(x + 1., y + 0.6, size + 1., size * 0.65, 0x352716, 179);
                dab(x, y - 1., size, size * 0.69, 0x505352, 252);
                dab(
                    x - 0.5,
                    y - 1.8,
                    size * 0.8,
                    size * 0.4,
                    if site.kind == Gold && i % 4 == 0 {
                        0xe0b35f
                    } else {
                        0xbdc0b3
                    },
                    243,
                );
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn plain() -> App {
        let mut app = App::new();
        app.game.entities.clear();
        app.seen.fill(2);
        app.cam = (40., 40.);
        app
    }

    #[test]
    fn approaches_need_a_nearby_visible_older_owner_building_and_respect_walls() {
        let mut app = plain();
        let mut wear = Wear::default();
        let add = |a: &mut App, p, k, x, y| a.game.spawn(p, k, x, y);
        let home = add(&mut app, 4, Keep, 36.5, 40.5);
        add(&mut app, 5, Keep, 44.5, 37.5);
        add(&mut app, 4, Farm, 44.5, 41.5);
        let foundation = add(&mut app, 4, Mine, 45.5, 40.5);
        app.game.entities[foundation].progress = 0.5;
        wear.update(&app.game.entities, &app.seen);
        assert!(wear.links.is_empty());
        let site = add(&mut app, 4, House, 44.5, 40.5);
        app.game.entities[site].progress = 0.;
        wear.update(&app.game.entities, &app.seen);
        assert_eq!(wear.links.len(), 1);
        assert_eq!(wear.links[0].1.id, home as u32);
        assert_eq!(wear.links[0].0.stage, 0);
        let wall = add(&mut app, 4, Palisade, 40.5, 40.5);
        wear.update(&app.game.entities, &app.seen);
        assert!(wear.links.is_empty());
        app.game.entities[wall].kind = Gate;
        wear.update(&app.game.entities, &app.seen);
        assert_eq!(wear.links.len(), 1);
        app.seen[tile(36.5, 40.5)] = 1;
        wear.update(&app.game.entities, &app.seen);
        assert!(wear.links.is_empty());
        app.game.entities[home].hp = 0;
        app.seen.fill(2);
        wear.update(&app.game.entities, &app.seen);
        assert!(wear.links.is_empty());
    }

    #[test]
    fn depletion_under_fog_cannot_change_sprites_minimap_or_cuttings() {
        let mut app = plain();
        let mut c = Canvas::new();
        for (i, kind) in [Wood, Stone, Gold].into_iter().enumerate() {
            app.game.spawn(NEUTRAL, kind, 38. + 2. * i as f32, 40.);
        }
        app.clean_field(&mut c);
        app.seen.fill(1);
        app.clean_field(&mut c);
        app.mini(&mut c);
        let before = c.pixels.clone();
        for e in &mut app.game.entities {
            e.hp = 0;
        }
        app.clean_field(&mut c);
        app.mini(&mut c);
        assert!(c.pixels == before);
        assert!(app.game.entities.iter().all(|e| app.visible(e)));
        app.seen.fill(2);
        app.clean_field(&mut c);
        assert!(app.game.entities.iter().all(|e| !app.visible(e)));
        assert_eq!(app.terrain.wear.sites.len(), 3);
        app.seen.fill(1);
        app.clean_field(&mut c);
        app.mini(&mut c);
        assert!(c.pixels != before);
        assert!(app.terrain.wear.sites.iter().all(|s| s.stage == SPENT));
        app.seen.fill(0);
        app.clean_field(&mut c);
        assert!(app.terrain.wear.sites.is_empty());
    }

    #[test]
    fn stationary_ground_tracks_work_and_stays_registered_across_pan_and_zoom() {
        let mut app = plain();
        let mut c = Canvas::new();
        app.grass(&mut c, true);
        let pasture = c.pixels.clone();
        assert!(app.terrain.wear.links.is_empty());
        let home = app.game.spawn(4, Keep, 37., 43.);
        let site = app.game.spawn(4, Stable, 42., 38.);
        app.game.entities[site].progress = 0.;
        app.grass(&mut c, true);
        let earth = c.pixels.clone();
        assert!(earth != pasture);
        app.game.entities[site].progress = 1.;
        app.grass(&mut c, true);
        let built = c.pixels.clone();
        assert!(built != earth);
        assert_eq!(app.terrain.wear.links.len(), 1);
        app.cam = (44.8, 39.1);
        app.zoom = 0.78;
        app.grass(&mut c, true);
        app.cam = (40., 40.);
        app.zoom = 1.;
        app.grass(&mut c, true);
        assert!(c.pixels == built);
        app.game.entities[home].hp = 0;
        app.game.entities[site].hp = 0;
        app.grass(&mut c, true);
        assert!(c.pixels == pasture);
    }
}
