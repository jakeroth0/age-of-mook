// Project every tile from the fixed world grid. The field is a ground layer,
// so walking through wheat never hides a soldier behind a building sprite.
use super::*;
use std::collections::HashSet;

const CORNERS: [(f32, f32); 4] = [(0., -34.), (66., 0.), (0., 34.), (-66., 0.)];
const EDGES: [(i32, i32); 4] = [(0, -2), (2, 0), (0, 2), (-2, 0)];
type Plots = HashSet<(usize, u32, u32)>;

// Use exact world positions. Rounding a staged or off-grid building down
// to a tile would create a false opening through an otherwise visible fence.
fn plot(p: usize, x: f32, y: f32) -> (usize, u32, u32) {
    (p, x.to_bits(), y.to_bits())
}

// Two farms on different mill grids can share just one tile. The low and
// high bits describe the first and second half of this edge, clockwise.
fn open_rail(occupied: &Plots, p: usize, x: f32, y: f32, side: usize) -> u8 {
    let (dx, dy) = EDGES[side];
    let (dx, dy) = (dx as f32, dy as f32);
    let neighbor = |t: f32| occupied.contains(&plot(p, x + dx - dy * t, y + dy + dx * t));
    if neighbor(0.) {
        return 0;
    }
    u8::from(!neighbor(-0.5)) | (u8::from(!neighbor(0.5)) << 1)
}

fn rail_segment(c: &mut Canvas, at: (f32, f32), z: f32, side: usize, halves: u8) {
    if halves == 3 {
        c.scenery(935 + side, at, z, 1., 256);
        return;
    }
    let a = CORNERS[side].0;
    let b = CORNERS[(side + 1) % 4].0;
    let mid = (at.0 + (a + b) * 0.5 * z).round() as i32;
    let columns = if (halves == 1) == (a < b) {
        0..mid
    } else {
        mid..W
    };
    c.world_sprite_in(935 + side, at, z, 1., 256, false, columns);
}
fn edge(at: (f32, f32), zoom: f32, n: usize) -> (i32, i32) {
    let corner = CORNERS[n % 4];
    (
        (at.0 + corner.0 * zoom).round() as i32,
        (at.1 + corner.1 * zoom).round() as i32,
    )
}
fn boundary(c: &mut Canvas, at: (f32, f32), zoom: f32, col: u32) {
    for i in 0..4 {
        c.line(edge(at, zoom, i), edge(at, zoom, i + 1), col);
    }
}
impl App {
    pub(super) fn farm_target(&self, raw: (f32, f32), id: Option<u32>) -> (f32, f32) {
        id.and_then(|n| self.game.entities.get(n as usize))
            .filter(|e| e.p == self.me && e.kind == Mill && e.hp > 0)
            .map_or(raw, |e| (e.x, e.y))
    }
    pub(super) fn site_in_sight(&self, (x, y): (f32, f32)) -> bool {
        [-1, 0, 1].iter().all(|dx| {
            [-1, 0, 1].iter().all(|dy| {
                let (u, v) = (x.floor() as i32 + dx, y.floor() as i32 + dy);
                (0..80).contains(&u)
                    && (0..80).contains(&v)
                    && self.seen[(80 * v + u) as usize] == 2
            })
        })
    }
    pub(super) fn farm_preview(&self, target: (f32, f32)) -> Option<(f32, f32)> {
        self.game
            .farm_site(self.me, target.0, target.1)
            .filter(|&p| self.site_in_sight(p))
    }
    pub(super) fn farm_ghost(&self, c: &mut Canvas, at: (f32, f32), ok: bool) {
        c.scenery(933, at, self.zoom, 1., if ok { 172 } else { 82 });
        boundary(c, at, self.zoom, if ok { 0xd4ff9a } else { RED });
    }
    pub(super) fn farmland(&self, c: &mut Canvas, clean: bool, hover: Option<u32>) {
        let z = self.zoom;
        let mut plots: Vec<_> = self
            .game
            .entities
            .iter()
            .filter(|e| matches!(e.kind, Farm | Mill) && self.visible(e))
            .filter_map(|e| {
                let at = self.project_f32(e.x, e.y);
                (at.0 > -240. && at.0 < W as f32 + 240. && at.1 > -150. && at.1 < H as f32 + 150.)
                    .then_some((e, at))
            })
            .collect();
        if !plots.iter().any(|(e, _)| e.kind == Farm) {
            return;
        }
        // The crop fringe extends over the footpath. Match the LAN ground
        // layer's back-to-front order regardless of construction sequence.
        plots.sort_unstable_by(|(a, _), (b, _)| {
            (a.x + a.y)
                .total_cmp(&(b.x + b.y))
                .then_with(|| (a.x - a.y).total_cmp(&(b.x - b.y)))
                .then_with(|| a.id.cmp(&b.id))
        });
        let occupied: Plots = plots.iter().map(|(e, _)| plot(e.p, e.x, e.y)).collect();
        for &(e, at) in &plots {
            let part = if e.kind == Mill {
                if !plots.iter().any(|(f, _)| {
                    f.kind == Farm
                        && f.p == e.p
                        && (f.x - e.x).abs() <= 2.
                        && (f.y - e.y).abs() <= 2.
                }) {
                    continue;
                }
                930
            } else if e.progress < 0.44 {
                931
            } else if e.progress < 1. {
                932
            } else if ((e.x.floor() as i32 * 17 + e.y.floor() as i32 * 5) % 7) < 2 {
                934
            } else {
                933
            };
            c.scenery(part, at, z, 1., 256);
        }
        for &(e, at) in &plots {
            if e.kind != Farm {
                continue;
            }
            let col = c.player_color(e.p);
            let mut marked = false;
            for i in 0..EDGES.len() {
                let halves = open_rail(&occupied, e.p, e.x, e.y, i);
                if halves == 0 {
                    continue;
                }
                rail_segment(c, at, z, i, halves);
                if !marked {
                    let (u, v) = CORNERS[i];
                    let (s, t) = CORNERS[(i + 1) % 4];
                    let post = if halves & 1 != 0 { 0.38 } else { 0.65 };
                    let x = (at.0 + (u * (1. - post) + s * post) * z).round() as i32;
                    let y = (at.1 + (v * (1. - post) + t * post - 3.6) * z).round() as i32;
                    let r = (z * 2.).round().max(1.) as i32;
                    c.rect((x - r - 1, y - r - 1, 2 * r + 2, 2 * r + 2), 0x402919);
                    c.rect((x - r, y - r, r * 2, r * 2), col);
                    marked = true;
                }
            }
            if clean {
                continue;
            }
            let selected = self.selected.contains(&e.id);
            if selected || hover == Some(e.id) {
                boundary(c, at, z, if selected { PAPER } else { GOLD });
            }
            if selected || hover == Some(e.id) || e.hp < e.max_hp || e.progress < 1. {
                let x = at.0.round() as i32 - 23;
                let y = (at.1 - 39. * z).round() as i32 - 4;
                let a = if e.progress < 1. {
                    e.progress
                } else {
                    e.hp as f32 / e.max_hp as f32
                };
                c.rect((x - 1, y - 1, 48, 5), INK);
                c.rect(
                    (x, y, (a * 46.) as i32, 3),
                    if e.progress < 1. { GOLD } else { col },
                );
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn staggered_fields_only_remove_the_covered_half_of_each_fence() {
        let mut occupied = Plots::new();
        for (side, (tx, ty)) in [(1., 0.), (0., 1.), (-1., 0.), (0., -1.)]
            .into_iter()
            .enumerate()
        {
            let (dx, dy) = EDGES[side];
            let (x, y) = (30.5 + dx as f32, 40.5 + dy as f32);
            let exposed = |neighbors: &Plots| open_rail(neighbors, 2, 30.5, 40.5, side);
            occupied.clear();
            occupied.insert(plot(1, x, y));
            occupied.insert(plot(2, x + 0.25, y + 0.25));
            assert_eq!(exposed(&occupied), 3);
            occupied.insert(plot(2, x - tx, y - ty));
            assert_eq!(exposed(&occupied), 2);
            occupied.insert(plot(2, x + tx, y + ty));
            assert_eq!(exposed(&occupied), 0);
            occupied.remove(&plot(2, x - tx, y - ty));
            assert_eq!(exposed(&occupied), 1);
            occupied.insert(plot(2, x, y));
            assert_eq!(exposed(&occupied), 0);
        }
    }

    #[test]
    fn cropped_rails_preserve_subpixel_alignment_and_clip_at_the_viewport() {
        let mut c = Canvas::new();
        for (at, zoom) in [((300.41, 201.72), 1.37), ((2.6, 271.5), 0.62)] {
            for side in 0..4 {
                c.pixels.fill(INK);
                rail_segment(&mut c, at, zoom, side, 3);
                let full = c.pixels.clone();
                c.pixels.fill(INK);
                rail_segment(&mut c, at, zoom, side, 1);
                if at.0 > 100. {
                    assert!(c.pixels.iter().any(|&px| px != INK));
                    assert!(c.pixels != full);
                }
                rail_segment(&mut c, at, zoom, side, 2);
                assert!(c.pixels == full, "rail {side} shifted along its join");
            }
        }
    }

    #[test]
    fn shift_click_uses_the_visible_preview_then_stops_at_eight_fields() {
        let mut app = App::new();
        app.me = 4;
        app.start();
        for e in &mut app.game.entities {
            if e.p == NEUTRAL {
                e.hp = 0;
            }
        }
        let pt = (30.5, 30.5);
        let mill = app.game.spawn(app.me, Mill, pt.0, pt.1);
        app.selected = (0..8)
            .map(|_| app.game.spawn(app.me, Worker, 30., 31.) as u32)
            .collect();
        app.game.players[app.me].wood = 800;
        app.seen.fill(2);
        app.seen[28 * 80 + 30] = 1;
        assert_eq!(app.farm_preview(pt), None);
        app.seen.fill(2);
        app.key(53);
        app.held[16] = true;
        let click = |app: &mut App| app.command_at((30.4, 30.2), Some(mill as u32));
        for _ in 0..8 {
            let preview = app.farm_preview(pt).unwrap();
            click(&mut app);
            assert_eq!(app.cursor, Some(Build(Farm)));
            let field = app.game.entities.last().unwrap();
            assert_eq!((field.x, field.y), preview);
            assert_eq!(app.game.camp_bonus(app.me, Farm, field.x, field.y), 15);
        }
        assert_eq!(app.farm_preview(pt), None);
        click(&mut app);
        assert_eq!(app.game.players[app.me].wood, 800 - 8 * 65);
        app.game.entities[mill].upgraded = true;
        assert_eq!(app.game.camp_bonus(app.me, Farm, 32.5, 30.5), 30);
        app.game.entities[mill].hp = 0;
        assert_eq!(app.game.camp_bonus(app.me, Farm, 32.5, 30.5), 0);
    }
}
