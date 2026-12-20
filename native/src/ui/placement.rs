// Planning and inspecting a building use the same simulation data. A plan is
// ephemeral. In particular, hovering never issues an order or reserves a site.
use super::*;

type Point = (f32, f32);
const WHEAT: u32 = 0xffda88;
const MINT: u32 = 0xa5f4ce;
const LILAC: u32 = 0xd3bcff;
const NEED_SIGHT: &str = "Keep the site in sight";
const BEYOND: &str = "Outside the map";

fn inside_map((x, y): Point) -> bool {
    (0.0..80.).contains(&x) && (0.0..80.).contains(&y)
}

#[derive(Debug)]
struct Site {
    kind: Kind,
    at: Point,
    // Nonempty when this is a placed structure, including foundations.
    id: Option<u32>,
    sections: Vec<(Point, bool, bool)>, // location, vertical, blocked
    error: Option<String>,
    costs: Vec<(String, bool)>,
    range: f32,
}
impl Site {
    fn new(kind: Kind, at: Point) -> Self {
        Self {
            kind,
            at,
            id: None,
            sections: vec![],
            error: None,
            costs: vec![],
            range: 0.,
        }
    }
    fn reject(&mut self, message: impl Into<String>) {
        if self.error.is_none() {
            self.error = Some(message.into());
        }
    }
    fn priced(&mut self, game: &Game, p: usize, count: i32) {
        let pl = &game.players[p];
        let [food, wood, gold] = player_cost(p, self.kind);
        for (price, stock, name) in [
            (food, pl.food, "food"),
            (wood, pl.wood, "wood"),
            (gold, pl.gold, "gold"),
            (stone_cost(self.kind), pl.stone, "stone"),
        ] {
            let total = price * count;
            if total > 0 {
                let short = total - stock;
                self.costs.push((format!("{total} {name}"), short > 0));
                if short > 0 {
                    self.reject(format!("Need {short} more {name}"));
                }
            }
        }
    }
}

impl App {
    fn in_sight(&self, at: Point) -> bool {
        inside_map(at) && self.seen[tile(at.0, at.1)] == 2
    }
    fn obstruction(&self, k: Kind, (x, y): Point) -> String {
        let r = k.radius();
        if x < r || y < r || x > 80. - r || y > 80. - r {
            return BEYOND.into();
        }
        // Do not identify an undiscovered or merely remembered obstacle.
        let blocker = self.game.entities.iter().find(|e| {
            self.in_sight((e.x, e.y))
                && e.blocks_site(k, x, y)
                && !(e.p == self.me
                    && e.progress >= 1.
                    && e.x == x
                    && e.y == y
                    && matches!((k, e.kind), (Gate, Palisade) | (StoneGate, Wall)))
        });
        if let Some(e) = blocker {
            if matches!(k, Gate | StoneGate) && e.kind.barrier() {
                let wall = if k == Gate { Palisade } else { Wall };
                if e.kind == wall && e.p == self.me && e.progress < 1. {
                    return format!("Finish the {} first", label(wall));
                }
                return format!("Use your {} or clear ground", label(wall));
            }
            if k == Farm && e.kind == Mill && e.p == self.me {
                return "No open plot at this mill".into();
            }
            return format!("Blocked by {}", label(e.kind));
        }
        if k.material().is_some() {
            "No clear camp site".into()
        } else if k == Farm {
            "No open plot".into()
        } else {
            "Choose clear ground".into()
        }
    }
    fn restrictions(&self, plan: &mut Site) {
        if !self.selected.iter().any(|&i| {
            self.game
                .entities
                .get(i as usize)
                .is_some_and(|e| e.p == self.me && e.kind == Worker && e.hp > 0 && !e.sheltered)
        }) {
            plan.reject("Select a villager first");
        }
        if self.held[16]
            && plan.kind != Farm
            && self.selected.iter().any(|&i| {
                self.game.entities.get(i as usize).is_some_and(|e| {
                    e.p == self.me && e.kind == Worker && e.hp > 0 && !e.sheltered && e.queue_full()
                })
            })
        {
            plan.reject("Order queue full");
        }
        if let Err(msg) = self.game.build_requirements(self.me, plan.kind) {
            plan.reject(msg);
        }
    }
    fn single_site(&self, k: Kind, point: Point, target: Option<u32>) -> Site {
        let at = if k == Farm {
            self.farm_target(point, target)
        } else {
            self.build_target(k, point, target)
        };
        let mut plan = Site::new(k, (at.0.floor() + 0.5, at.1.floor() + 0.5));
        if !inside_map(point) {
            plan.reject(BEYOND);
        } else if !self.in_sight(point) || !self.in_sight(at) {
            plan.reject(NEED_SIGHT);
        } else if let Some((site, source)) = self.game.preview_foundation(k, at.0, at.1) {
            // Resource snapping can move a valid site away from the cursor.
            // Validate that actual position before displaying or paying for it.
            let hidden_resource = source.is_some_and(|id| {
                let e = &self.game.entities[id as usize];
                !self.in_sight((e.x, e.y))
            });
            if hidden_resource || !self.in_sight(site) || (k == Farm && !self.site_in_sight(site)) {
                plan.reject(NEED_SIGHT);
            } else {
                plan.at = site;
                plan.range = self.game.structure_range(self.me, k);
                self.restrictions(&mut plan);
                if k == Farm {
                    if let Err(msg) = self.game.choose_farmer(
                        self.me,
                        &self.selected,
                        site.0,
                        site.1,
                        self.held[16],
                    ) {
                        plan.reject(msg);
                    }
                }
            }
        } else {
            plan.reject(self.obstruction(k, plan.at));
        }
        plan.priced(&self.game, self.me, 1);
        plan
    }
    pub(in crate::ui) fn construction_error(
        &self,
        k: Kind,
        point: Point,
        target: Option<u32>,
    ) -> Option<String> {
        self.single_site(k, point, target).error
    }
    fn wall_plan(&self, k: Kind, from: Point, to: Point) -> Site {
        let tiles = wall_tiles(from.0, from.1, to.0, to.1);
        let mut plan = Site::new(k, to);
        if tiles.is_empty() {
            plan.reject(if inside_map(from) && inside_map(to) {
                "Maximum 24 sections"
            } else {
                BEYOND
            });
            return plan;
        }
        for (i, &at) in tiles.iter().enumerate() {
            if self.has_barrier(at.0, at.1) {
                continue;
            }
            let other = tiles.get(i + 1).or_else(|| tiles.get(i.saturating_sub(1)));
            let flip = other.is_some_and(|&(_, v)| v != at.1);
            let blocked = !self.in_sight(at) || !self.game.free_site(k, at.0, at.1, None);
            if blocked {
                if !self.in_sight(at) {
                    plan.reject("Keep the wall in sight");
                } else {
                    plan.reject(self.obstruction(k, at));
                }
            }
            plan.sections.push((at, flip, blocked));
        }
        if plan.sections.is_empty() {
            plan.reject("Already walled");
        }
        self.restrictions(&mut plan);
        plan.priced(&self.game, self.me, plan.sections.len() as i32);
        plan
    }

    fn inspect_site(&self, hover: Option<u32>) -> Option<Site> {
        if self.page != Page::Play {
            return None;
        }
        if let Some(Build(k)) = self.cursor {
            if !self.field_at(self.pos) {
                return None;
            }
            let pt = self.unproject(self.pos);
            return Some(if matches!(k, Wall | Palisade) {
                self.wall_plan(k, self.unproject(self.drag.unwrap_or(self.pos)), pt)
            } else {
                self.single_site(k, pt, hover)
            });
        }
        if self.cursor.is_some() || self.selected.len() != 1 || self.drag.is_some() {
            return None;
        }
        let e = self.selected()?;
        if e.p >= NEUTRAL || !self.visible(e) || !e.kind.structure() {
            return None;
        }
        let range = self.game.structure_range(e.p, e.kind);
        if range == 0. && (e.p != self.me || e.kind.material().is_none()) {
            return None;
        }
        let mut site = Site::new(e.kind, (e.x, e.y));
        site.id = Some(e.id);
        site.range = range;
        Some(site)
    }
}

// Project a circle in tile space through the same transform as the terrain.
// The edge is shaded in screen pixels so it stays thin as the player zooms.
fn ring(c: &mut Canvas, (cx, cy): Point, zoom: f32, radius: f32, color: u32) {
    let rx = radius * 33. * 2f32.sqrt() * zoom;
    let ry = radius * 17. * 2f32.sqrt() * zoom;
    let outer = 1. + 3.5 / ry;
    let inner = 1. - 3.5 / ry;
    let edge_only = color == LILAC;
    let border = if color == WHEAT { 0xf1b54e } else { color };
    let fill = if color == WHEAT { 0xffc14b } else { color };
    let highlight = if color == WHEAT { 0xfff7d1 } else { 0xecfff6 };
    let first = (cy - ry - 4.).max(TOP as f32) as i32;
    let last = (cy + ry + 5.).min(H as f32) as i32;
    for y in first..last {
        let dy = (y as f32 + 0.5 - cy) / ry;
        let span = rx * (outer * outer - dy * dy).max(0.).sqrt();
        let left = (cx - span).max(0.) as i32;
        let right = (cx + span + 1.).min(W as f32) as i32;
        if right <= left {
            continue;
        }
        let line = &mut c.pixels[(y * W + left) as usize..(y * W + right) as usize];
        for (i, pixel) in line.iter_mut().enumerate() {
            let dx = (i as f32 + left as f32 + 0.5 - cx) / rx;
            let mag = dx * dx + dy * dy;
            if mag < 1. && !edge_only {
                *pixel = blend(*pixel, fill, (17. + 21. * mag * mag) as u32);
            }
            if mag < inner * inner {
                continue;
            }
            let dist = ((mag - 1.) * 0.5 / ((dx / rx).powi(2) + (dy / ry).powi(2)).sqrt()).abs();
            if dist >= 3.4 {
                continue;
            }
            let segment = (dy.atan2(dx) / std::f32::consts::TAU * 96. + 0.34).rem_euclid(1.);
            if color != WHEAT && segment > 0.64 {
                continue;
            }
            *pixel = blend(
                *pixel,
                0x241e18,
                ((3.4 - dist) * 88.).clamp(0., 156.) as u32,
            );
            *pixel = blend(
                *pixel,
                border,
                ((1.85 - dist) * 185.).clamp(0., 212.) as u32,
            );
            if segment < if color == WHEAT { 0.68 } else { 0.36 } {
                *pixel = blend(
                    *pixel,
                    highlight,
                    ((1.65 - dist) * 248.).clamp(0., 256.) as u32,
                );
            }
        }
    }
    if color == WHEAT {
        for (x, y) in [(cx + rx, cy), (cx, cy + ry), (cx - rx, cy), (cx, cy - ry)] {
            for (size, col) in [
                (7i32, 0x32261c),
                (6, 0xffe4a1),
                (4, 0xc38937),
                (2, 0xfff7d1),
            ] {
                for j in -size..=size {
                    let w = size - j.abs();
                    c.rect(
                        (x.round() as i32 - w, y.round() as i32 + j, 2 * w + 1, 1),
                        col,
                    );
                }
            }
        }
    }
}

fn footprint(c: &mut Canvas, (x, y): Point, scale: f32, color: u32, fill: bool) {
    let (w, h) = (66. * scale, 34. * scale);
    if fill {
        for j in (y - h).ceil() as i32..=(y + h).floor() as i32 {
            let half = (w * (1. - (j as f32 - y).abs() / h)).round() as i32;
            c.shade((x.round() as i32 - half, j, half * 2 + 1, 1), color, 123);
        }
    }
    let pts = [(x, y - h), (x + w, y), (x, y + h), (x - w, y)]
        .map(|(u, v)| (u.round() as i32, v.round() as i32));
    for i in 0..4 {
        let ((a, b), (d, e)) = (pts[i], pts[(i + 1) % 4]);
        c.line((a, b + 1), (d, e + 1), INK);
        c.line((a, b), (d, e), color);
    }
}

struct Info {
    rows: Vec<(String, u32)>,
    cost: Vec<(String, bool)>,
    attack: f32,
}
impl Info {
    fn new(site: &Site) -> Self {
        Self {
            rows: vec![],
            cost: site.costs.clone(),
            attack: site.range,
        }
    }
    fn add(&mut self, text: impl Into<String>, color: u32) {
        self.rows.push((text.into(), color));
    }
}
impl App {
    fn camp_targets<'a>(&'a self, site: &'a Site) -> impl Iterator<Item = (&'a Entity, bool)> {
        let station = site.kind.material();
        let p = self.me;
        let base = site.id.map_or(15, |id| {
            if self.game.entities[id as usize].upgraded {
                30
            } else {
                15
            }
        });
        self.game.entities.iter().filter_map(move |e| {
            if e.hp <= 0
                || !(e.kind.resource() || e.kind == Farm && e.p == p && e.progress >= 1.)
                || station != Some(e.kind.harvest())
                || !self.in_sight((e.x, e.y))
                || e.dist2(site.at.0, site.at.1) > Game::CAMP_RADIUS.powi(2)
            {
                return None;
            }
            let existing = self.game.camp_bonus(p, e.kind, e.x, e.y);
            let gains = if site.id.is_none() {
                existing < base
            } else {
                existing <= base
            };
            Some((e, gains))
        })
    }
    fn camp_overlay(&self, c: &mut Canvas, site: &Site, info: &mut Info) {
        let upgrade = site
            .id
            .is_some_and(|id| self.game.entities[id as usize].upgraded);
        let color = if upgrade { GOLD } else { MINT };
        let pt = self.project_f32(site.at.0, site.at.1);
        ring(c, pt, self.zoom, Game::CAMP_RADIUS, color);
        let mut improved = 0;
        let mut covered = 0;
        for (node, gains) in self.camp_targets(site) {
            let tint = if gains {
                improved += 1;
                color
            } else {
                covered += 1;
                SOFT
            };
            let loc = self.project_f32(node.x, node.y);
            if node.kind == Farm {
                footprint(c, loc, self.zoom, tint, gains);
            } else {
                let (x, y) = (loc.0.round() as i32, loc.1.round() as i32);
                let rw = (28. * self.zoom) as i32;
                c.oval(x, y, rw + 1, rw / 2 + 1, INK, 200, true);
                c.oval(x, y, rw, rw / 2, tint, 254, true);
            }
        }
        let bonus = if upgrade { 30 } else { 15 };
        if site.id.is_none() {
            info.add(
                format!("+{bonus}% gathering  /  {} tiles", Game::CAMP_RADIUS),
                color,
            );
            if covered > 0 {
                info.add(
                    format!("{improved} new  /  {covered} already covered"),
                    SOFT,
                );
            } else if improved == 0 {
                info.add("No matching resources", GOLD);
            } else {
                info.add(format!("{improved} in range"), PAPER);
            }
        } else {
            info.add(
                format!(
                    "+{bonus}%  /  {} tiles  /  {improved} served",
                    Game::CAMP_RADIUS
                ),
                color,
            );
            if covered > 0 {
                info.add(format!("{covered} with better tools elsewhere"), SOFT);
            }
        }
    }
    fn district_overlay(&self, c: &mut Canvas, site: &Site, info: &mut Info) {
        let home = self.game.district_home(self.me);
        let at = self.project_f32(home.x, home.y);
        ring(c, at, self.zoom, Game::DISTRICT_RADIUS, LILAC);
        let mut count = 0;
        for b in self.game.district_buildings(self.me) {
            count += 1;
            footprint(
                c,
                self.project_f32(b.x, b.y),
                self.zoom * b.kind.radius(),
                LILAC,
                false,
            );
        }
        let adds =
            site.id.is_none() && home.dist2(site.at.0, site.at.1) <= Game::DISTRICT_RADIUS.powi(2);
        let projected = count + usize::from(adds);
        let bonus = Game::district_bonus(projected);
        let goal = if projected <= 3 { 3 } else { 6 };
        let status = if projected > 6 {
            format!("{projected}")
        } else {
            format!("{projected}/{goal}")
        };
        if site.id.is_none() && !adds {
            info.add("Beyond 12-tile district", LILAC);
        } else {
            let when = if adds { "On finish" } else { "District" };
            info.add(format!("{when}  {status}  /  +{bonus}% production"), LILAC);
        }
    }
    // Draw terrain effects beneath all actors. Screen labels are deferred
    // until the ghost and effects have been painted.
    fn ground_plan(&self, c: &mut Canvas, site: &Site) -> Info {
        let mut info = Info::new(site);
        let pt = self.project_f32(site.at.0, site.at.1);
        if site.range > 0. {
            ring(c, pt, self.zoom, site.range, WHEAT);
        }
        if let Some(error) = &site.error {
            info.add(error.clone(), RED);
        } else {
            if site.kind.material().is_some() {
                self.camp_overlay(c, site, &mut info);
                if site.kind == Mill && self.me == 4 && site.id.is_none() {
                    info.add("+8 population capacity", PAPER);
                }
            } else if site.kind == Farm {
                let bonus = self.game.camp_bonus(self.me, Farm, site.at.0, site.at.1);
                if bonus > 0 {
                    info.add(format!("Mill bonus  +{bonus}%"), MINT);
                } else {
                    info.add("Outside mill coverage", GOLD);
                }
            } else if matches!(site.kind, Gate | StoneGate)
                && self.has_barrier(site.at.0, site.at.1)
            {
                info.add(
                    if site.kind == Gate {
                        "Replaces Palisade"
                    } else {
                        "Replaces Stone Wall"
                    },
                    MINT,
                );
            }
            if self.me == 2
                && !site.kind.barrier()
                && (site.id.is_none()
                    || site.kind == Keep && Some(self.game.district_home(2).id) == site.id)
            {
                self.district_overlay(c, site, &mut info);
            }
        }
        if !site.sections.is_empty() {
            let n = site.sections.len();
            info.add(
                format!("{n} new section{}", if n == 1 { "" } else { "s" }),
                SOFT,
            );
        }
        if site
            .id
            .is_some_and(|id| self.game.entities[id as usize].progress < 1.)
        {
            info.add("Active when complete", SOFT);
        }
        info
    }
}

pub(super) struct Preview {
    site: Site,
    info: Info,
}

impl App {
    // Draw only over visible terrain. Use the snapped foundation (or the
    // current wall endpoint), so mouse movement inside a tile cannot move
    // the lines. No occupancy queries here: neighbors are measurement only.
    fn placement_grid(&self, c: &mut Canvas, site: &Site) {
        let (x, y) = site.at;
        let center = if matches!(site.kind, Palisade | Wall) {
            (x.floor() + 0.5, y.floor() + 0.5)
        } else {
            (x, y)
        };
        if !self.in_sight(center) {
            return;
        }
        // A 2×2 field straddles a grid intersection. Stronger lines at
        // ±1, ±3, … mark neighboring plots. Other buildings center on a cell.
        let farm = site.kind == Farm;
        let phase = if farm { 0. } else { 0.5 };
        let radius = if farm { 5. } else { 4.5 };
        let (cx, cy) = self.project_f32(center.0, center.1);
        let rx = radius * 33. * 2f32.sqrt() * self.zoom;
        let ry = radius * 17. * 2f32.sqrt() * self.zoom;
        let dx = 1. / (66. * self.zoom);
        let dy = 1. / (34. * self.zoom);
        let spacing = 1. / dx.hypot(dy);
        let limit = radius * radius;
        let left = (cx - rx).max(0.) as i32;
        let right = (cx + rx).ceil().min(W as f32) as i32;
        let top = (cy - ry).max(TOP as f32) as i32;
        let bottom = (cy + ry).ceil().min(H as f32) as i32;
        for j in top..bottom {
            let b = (j as f32 + 0.5 - cy) * dy;
            for i in left..right {
                // Inverse of project_f32, sampled at pixel centers. Distance
                // to the closest line is in screen pixels at every zoom.
                let a = (i as f32 + 0.5 - cx) * dx;
                let (u, v) = (b + a, b - a);
                let r2 = u * u + v * v;
                if r2 >= limit {
                    continue;
                }
                let (s, t) = ((u - phase).round(), (v - phase).round());
                let (du, dv) = ((u - phase - s).abs(), (v - phase - t).abs());
                let dist = du.min(dv) * spacing;
                if dist >= 2. || !self.in_sight((center.0 + u, center.1 + v)) {
                    continue;
                }
                let plot = farm && (if du < dv { s } else { t }) as i32 & 1 != 0;
                let fade = ((limit - r2) / (limit - 4.)).min(1.);
                let alpha = if plot { 131. } else { 93. };
                let pixel = &mut c.pixels[(j * W + i) as usize];
                *pixel = blend(*pixel, INK, ((2. - dist).min(1.) * 56. * fade) as u32);
                *pixel = blend(
                    *pixel,
                    0xfff1cc,
                    ((1.1 - dist).clamp(0., 1.) * alpha * fade) as u32,
                );
            }
        }
    }

    pub(super) fn plan_terrain(&self, c: &mut Canvas, hover: Option<u32>) -> Option<Preview> {
        let site = self.inspect_site(hover)?;
        if site.id.is_none() {
            self.placement_grid(c, &site);
        }
        let info = self.ground_plan(c, &site);
        Some(Preview { site, info })
    }
    fn draw_ghost(&self, c: &mut Canvas, kind: Kind, at: Point, flip: bool, blocked: bool) {
        let pos = self.project_f32(at.0, at.1);
        let tint = if blocked { RED } else { SEA };
        if kind == Farm {
            self.farm_ghost(c, pos, !blocked);
        } else {
            // Collision clearances are fractional. Outline whole grid cells.
            let half_width = kind.radius().floor() + 0.5;
            footprint(c, pos, self.zoom * half_width, tint, true);
            c.world_sprite(
                sprite(self.me, kind),
                pos,
                self.zoom,
                1.,
                if blocked { 108 } else { 166 },
                flip,
            );
        }
        if blocked {
            let (x, y) = (pos.0.round() as i32, pos.1.round() as i32);
            c.oval(x, y, 10, 10, INK, 210, false);
            for i in -1..=1 {
                c.line((x - 5 + i, y - 5), (x + 5 + i, y + 5), RED);
                c.line((x + 5 + i, y - 5), (x - 5 + i, y + 5), RED);
            }
        }
    }
    pub(super) fn plan_overlay(
        &self,
        c: &mut Canvas,
        preview: Preview,
        vertical: impl Fn(f32, f32) -> bool,
    ) {
        let Preview { site, info } = preview;
        let (x, y) = self.project(site.at.0, site.at.1);
        if site.id.is_some() {
            if (0..W).contains(&x) && (TOP..H).contains(&y) {
                info.selected(c, x, y, (site.kind.radius() * 34. * self.zoom) as i32);
            }
            return;
        }
        let k = site.kind;
        if matches!(k, Wall | Palisade) {
            let blocked_line = site.error.is_some() && !site.sections.iter().any(|entry| entry.2);
            for &(at, flip, blocked) in &site.sections {
                self.draw_ghost(c, k, at, flip, blocked || blocked_line);
            }
        } else {
            let flip = matches!(k, Gate | StoneGate) && vertical(site.at.0, site.at.1);
            self.draw_ghost(c, k, site.at, flip, site.error.is_some());
        }
        // Keep the card away from both a snapped foundation and the pointer.
        // A camp usually sits at the center of a farm cluster. Prefer the
        // outer edge of the influence ring to keep its affected plots visible.
        let gap = if k.material().is_some() && site.error.is_none() {
            (Game::CAMP_RADIUS * 33. * 2f32.sqrt() * self.zoom + 10.).min(376.) as i32
        } else {
            (k.radius() * 66. * self.zoom).ceil() as i32 + 14
        };
        let (left, right) = (
            (x - gap).min(self.pos.0 - 26),
            (x + gap).max(self.pos.0 + 26),
        );
        info.build(c, k, left, right, y, site.error.is_some());
    }
}

impl Info {
    fn selected(mut self, c: &mut Canvas, x: i32, y: i32, gap: i32) {
        if self.attack > 0. {
            self.rows
                .insert(0, (format!("Attack range   {} tiles", self.attack), WHEAT));
        }
        if self.rows.is_empty() {
            return;
        }
        let w = self
            .rows
            .iter()
            .map(|(t, _)| Canvas::width(t, 14, 1))
            .max()
            .unwrap()
            + 24;
        let h = 10 + self.rows.len() as i32 * 19;
        let left = (x - w / 2).clamp(8, W - 8 - w);
        let top = if y + gap + h + 5 < 572 {
            y + gap + 5
        } else {
            (y - gap - h - 69).max(68)
        };
        c.shade((left, top, w, h), INK, 222);
        c.border((left, top, w, h), BRASS);
        for (i, (t, col)) in self.rows.iter().enumerate() {
            c.center(left + w / 2, top + 19 + 19 * i as i32, t, 14, *col, 1);
        }
    }
    fn build(self, c: &mut Canvas, kind: Kind, left: i32, right: i32, cy: i32, blocked: bool) {
        let n = self.rows.len() as i32 + i32::from(self.attack > 0.);
        let row = self
            .rows
            .iter()
            .map(|(text, _)| Canvas::width(text, 15, 1) + 30)
            .max()
            .unwrap_or(0);
        let w = 205
            .max(self.cost.len() as i32 * 96)
            .max(row)
            .max(Canvas::width(label(kind), 19, 2) + 30)
            .min(326);
        let h = 41 + n * 21 + if self.cost.is_empty() { 0 } else { 29 };
        let x = if right + w + 8 <= W || left < w + 8 && right <= W - left {
            right.clamp(8, W - w - 8)
        } else {
            (left - w).clamp(8, W - w - 8)
        };
        let y = (cy - h + 10).clamp(TOP + 6, 572 - h);
        c.shade((x - 3, y + 2, w + 6, h + 4), INK, 66);
        c.shade((x - 1, y, w + 2, h + 3), INK, 128);
        c.shade((x, y, w, h), 0x0c1b27, 249);
        c.border((x, y, w, h), 0xb08a51);
        c.rect(
            (x + 1, y + 1, w - 2, 2),
            if blocked { RED } else { 0xeac482 },
        );
        c.text(x + 15, y + 28, label(kind), 19, PAPER, 2);
        let mut baseline = y + 51;
        if self.attack > 0. {
            c.text(x + 15, baseline, "Attack range", 15, SOFT, 0);
            let range = format!("{} tiles", self.attack);
            c.text(
                x + w - 15 - Canvas::width(&range, 17, 1),
                baseline,
                &range,
                17,
                WHEAT,
                1,
            );
            baseline += 21;
        }
        for (text, col) in self.rows {
            let size = fit(&text, 15, w - 30, 1);
            c.text(x + 15, baseline, &text, size, col, 1);
            baseline += 21;
        }
        if self.cost.is_empty() {
            return;
        }
        c.rect((x + 15, y + h - 31, w - 30, 1), 0x455460);
        let count = self.cost.len() as i32;
        let span = (w - 12) / count;
        for (i, (text, short)) in self.cost.iter().enumerate() {
            let a = x + 6 + i as i32 * span;
            if i != 0 {
                c.rect((a, y + h - 23, 1, 13), 0x54616a);
            }
            c.text(
                a + 9,
                y + h - 11,
                text,
                fit(text, 15, span - 17, 1),
                if *short { RED } else { PAPER },
                1,
            );
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const AT: Point = (30.5, 30.5);
    fn scenario(p: usize) -> App {
        let mut a = App::new();
        a.me = p;
        a.start();
        a.seen.fill(2);
        for e in &mut a.game.entities {
            if e.p == NEUTRAL {
                e.hp = 0;
            }
        }
        a.cam = AT;
        a.pos = (640, 310);
        a.selected = vec![a.game.spawn(p, Worker, 27.5, 27.5) as u32];
        a.game.players[p].wood = 1_000;
        a.game.players[p].gold = 1_000;
        a.game.players[p].stone = 1_000;
        a
    }

    #[test]
    fn grid_tracks_the_snapped_footprint_and_clips_to_current_sight() {
        let mut app = scenario(3);
        let mut canvas = Canvas::new();
        let sample = |app: &App, canvas: &Canvas, u: f32, v: f32| {
            let (x, y) = app.project(AT.0 + u, AT.1 + v);
            let at = (y * W + x) as usize;
            canvas.pixels[at - 1..=at + 1]
                .iter()
                .max()
                .copied()
                .unwrap()
        };
        for zoom in [0.62, 1., 1.72, 2.] {
            app.zoom = zoom;
            app.cursor = Some(Build(House));
            canvas.pixels.fill(INK);
            let preview = app.plan_terrain(&mut canvas, None).unwrap();
            assert_eq!(preview.site.at, AT);
            assert_eq!(sample(&app, &canvas, 0., 0.), INK);
            let edge = sample(&app, &canvas, 0.5, 0.);
            let far = sample(&app, &canvas, 3.5, 0.);
            assert!(edge > far && far > INK);
            assert_eq!(sample(&app, &canvas, 5.5, 0.), INK);

            app.cursor = Some(Build(Farm));
            app.seen[tile(32.5, 30.5)] = 1;
            canvas.pixels.fill(INK);
            let preview = app.plan_terrain(&mut canvas, None).unwrap();
            assert_eq!(preview.site.at, AT);
            assert_ne!(sample(&app, &canvas, 0., 0.), INK);
            assert_ne!(sample(&app, &canvas, 1., 0.5), INK);
            assert_eq!(sample(&app, &canvas, 0.5, 0.5), INK);
            assert_eq!(sample(&app, &canvas, 2., 0.), INK);
            assert_ne!(sample(&app, &canvas, -2., 0.), INK);
            app.seen.fill(2);
        }
    }

    #[test]
    fn preview_and_selected_weapon_ranges_track_owner_and_age() {
        let mut a = scenario(5);
        a.cursor = Some(Build(Tower));
        let plan = a.inspect_site(None).unwrap();
        assert_eq!(plan.range, 8.5);
        assert!(plan.error.is_none());
        assert_eq!(
            plan.costs,
            [("95 wood".into(), false), ("40 gold".into(), false)]
        );
        a.command_at(AT, None);
        assert_eq!(a.game.players[5].wood, 905);
        assert_eq!(a.game.players[5].gold, 960);
        let tower = a.game.entities.last().unwrap().id;
        a.selected = vec![tower];
        let placed = a.inspect_site(None).unwrap();
        assert_eq!(placed.id, Some(tower));
        assert_eq!(placed.range, plan.range);
        // Selecting a tower still paints only its attack range. In particular
        // the construction grid must disappear as soon as the order is given.
        let mut canvas = Canvas::new();
        canvas.pixels.fill(INK);
        a.ground_plan(&mut canvas, &placed);
        let expected = canvas.pixels.clone();
        canvas.pixels.fill(INK);
        a.plan_terrain(&mut canvas, None).unwrap();
        assert!(canvas.pixels == expected);

        let mut a = scenario(4);
        assert_eq!(a.single_site(Tower, AT, None).range, 7.);
        assert_eq!(
            a.single_site(Castle, AT, None).error.as_deref(),
            Some("Requires Age III")
        );
        a.game.players[4].age = 3;
        assert_eq!(a.single_site(Castle, AT, None).range, 9.);
        a.selected = vec![a.game.district_home(4).id];
        for age in 1..=4 {
            a.game.players[4].age = age;
            assert_eq!(a.inspect_site(None).unwrap().range, 5.5 + age as f32);
        }
    }

    #[test]
    fn snapped_mine_checks_both_ends_before_payment() {
        let mut a = scenario(4);
        let node = a.game.spawn(NEUTRAL, Gold, AT.0, AT.1) as u32;
        a.cursor = Some(Build(Mine));
        let site = a.inspect_site(Some(node)).unwrap();
        assert!(site.error.is_none());
        assert_ne!(site.at, AT);
        a.seen[tile(site.at.0, site.at.1)] = 1;
        assert_eq!(
            a.inspect_site(Some(node)).unwrap().error.as_deref(),
            Some(NEED_SIGHT)
        );
        a.command_at(AT, Some(node));
        assert_eq!(a.game.players[4].wood, 1_000);
        a.seen.fill(2);
        // A visible cursor just beside a hidden resource must not expose it.
        a.seen[tile(AT.0, AT.1)] = 1;
        let hidden = a.single_site(Mine, (31.5, 30.5), None);
        assert_eq!(hidden.error.as_deref(), Some(NEED_SIGHT));
        assert_eq!(hidden.at, (31.5, 30.5));
        a.seen.fill(2);
        a.command_at(AT, Some(node));
        let placed = a.game.entities.last().unwrap();
        assert_eq!(placed.kind, Mine);
        assert_eq!((placed.x, placed.y), site.at);
    }

    #[test]
    fn mill_counts_visible_matching_targets_once_at_the_true_boundary() {
        let mut a = scenario(3);
        let plan = a.single_site(Mill, AT, None);
        assert_eq!(plan.costs, [("35 wood".into(), false)]);
        let farm = a.game.spawn(3, Farm, 37.5, 30.5) as u32;
        let deer = a.game.spawn(NEUTRAL, Deer, 27.5, 30.5) as u32;
        a.game.spawn(3, Farm, 30.5, 37.6);
        a.game.spawn(4, Farm, 32.5, 30.5);
        a.game.spawn(NEUTRAL, Wood, 33.5, 32.5);
        a.game.spawn(NEUTRAL, Food, 31.5, 34.5);
        a.seen[tile(31.5, 34.5)] = 1;
        let targets = |a: &App| {
            a.camp_targets(&plan)
                .map(|(e, b)| (e.id, b))
                .collect::<Vec<_>>()
        };
        assert_eq!(targets(&a), [(farm, true), (deer, true)]);
        let mill = a.game.spawn(3, Mill, 42.5, 30.5);
        assert_eq!(targets(&a), [(farm, false), (deer, true)]);
        a.game.entities[mill].upgraded = true;
        let second = a.game.spawn(3, Mill, AT.0, AT.1);
        assert_eq!(a.game.camp_bonus(3, Farm, 37.5, 30.5), 30);
        assert_eq!(a.game.camp_bonus(3, Deer, 27.5, 30.5), 15);
        a.selected = vec![second as u32];
        let selected = a.inspect_site(None).unwrap();
        let targets: Vec<_> = a.camp_targets(&selected).map(|(e, b)| (e.id, b)).collect();
        assert_eq!(targets, [(farm, false), (deer, true)]);
    }

    #[test]
    fn drag_skips_owned_sections_and_flags_blocked_hidden_and_unaffordable_tiles() {
        let mut a = scenario(4);
        a.game.spawn(4, Palisade, 31.5, 30.5);
        let blocker = a.game.spawn(0, Spear, 32.5, 30.5);
        let line = |a: &App| a.wall_plan(Palisade, AT, (34.5, 30.5));
        let plan = line(&a);
        assert_eq!(plan.costs, [("32 wood".into(), false)]);
        assert_eq!(plan.sections.len(), 4);
        assert_eq!(plan.sections.iter().filter(|s| s.2).count(), 1);
        assert_eq!(plan.error.as_deref(), Some("Blocked by Spearman"));
        a.seen[tile(32.5, 30.5)] = 0;
        assert_eq!(line(&a).error.as_deref(), Some("Keep the wall in sight"));
        a.seen.fill(2);
        a.game.entities[blocker].hp = 0;
        a.game.players[4].wood = 31;
        assert_eq!(line(&a).error.as_deref(), Some("Need 1 more wood"));
        a.game.players[4].wood = 32;
        assert!(line(&a).error.is_none());
        assert!(a.wall_plan(Palisade, AT, (54.5, 30.5)).error.is_some());
        a.game
            .wall_with_shift(&a.selected, Palisade, AT, (34.5, 30.5), false)
            .unwrap();
        assert_eq!(a.game.players[4].wood, 0);
        assert_eq!(line(&a).error.as_deref(), Some("Already walled"));
    }

    #[test]
    fn gate_requires_own_finished_matching_wall_or_clear_ground() {
        let mut a = scenario(1);
        a.game.players[1].age = 2;
        assert!(a.single_site(Gate, AT, None).error.is_none());
        let i = a.game.spawn(1, Palisade, AT.0, AT.1);
        assert!(a.single_site(Gate, AT, None).error.is_none());
        assert!(a.single_site(StoneGate, AT, None).error.is_some());
        a.game.entities[i].progress = 0.5;
        assert_eq!(
            a.single_site(Gate, AT, None).error.as_deref(),
            Some("Finish the Palisade first")
        );
        a.game.entities[i].progress = 1.;
        a.game.entities[i].p = 2;
        assert!(a.single_site(Gate, AT, None).error.is_some());
    }

    #[test]
    fn district_projects_only_finished_non_barriers_within_twelve_tiles() {
        let mut a = scenario(2);
        let home = a.game.district_home(2);
        let (x, y) = (home.x, home.y);
        a.cam = (x, y);
        let mut c = Canvas::new();
        a.game.spawn(2, House, x - 3., y);
        a.game.spawn(2, House, x - 6., y);
        a.game.spawn(2, Wall, x - 8., y);
        let pending = a.game.spawn(2, House, x + 3., y);
        a.game.entities[pending].progress = 0.5;
        a.game.spawn(2, House, x - 13., y + 3.);
        assert_eq!(a.game.district_buildings(2).count(), 2);
        let inside = a.single_site(House, (x - 12., y), None);
        let outside = a.single_site(House, (x - 13., y), None);
        let at_three = a.ground_plan(&mut c, &inside);
        assert!(at_three.rows[0].0.contains("3/3  /  +10%"));
        assert!(a.ground_plan(&mut c, &outside).rows[0].0.contains("Beyond"));
        a.game.entities[pending].progress = 1.;
        a.game.spawn(2, House, x, y + 3.);
        a.game.spawn(2, House, x, y + 6.);
        let at_six = a.ground_plan(&mut c, &inside);
        assert!(at_six.rows[0].0.contains("6/6  /  +20%"));
    }
}
