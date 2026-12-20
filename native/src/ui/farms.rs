// Project every tile from the fixed world grid. The field is a ground layer,
// so walking through wheat never hides a soldier behind a building sprite.
use super::*;
use std::collections::HashSet;

const CORNERS: [(f32, f32); 4] = [(0., -34.), (66., 0.), (0., 34.), (-66., 0.)];
const EDGES: [(i32, i32); 4] = [(0, -2), (2, 0), (0, 2), (-2, 0)];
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
    fn site_in_sight(&self, (x, y): (f32, f32)) -> bool {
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
    pub(super) fn farm_ghost(&self, c: &mut Canvas, hover: Option<u32>) {
        let raw = self.unproject(self.pos);
        let pt = self.farm_target(raw, hover);
        let ok = self.farm_preview(pt);
        let (u, v) = ok.unwrap_or((raw.0.floor() + 0.5, raw.1.floor() + 0.5));
        let at = self.project_f32(u, v);
        c.scenery(933, at, self.zoom, 1., if ok.is_some() { 172 } else { 82 });
        boundary(c, at, self.zoom, if ok.is_some() { 0xd4ff9a } else { RED });
    }
    pub(super) fn farmland(&self, c: &mut Canvas, clean: bool, hover: Option<u32>) {
        let z = self.zoom;
        let plots: Vec<_> = self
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
        let occupied: HashSet<_> = plots
            .iter()
            .map(|(e, _)| (e.p, e.x.floor() as i32, e.y.floor() as i32))
            .collect();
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
            for (i, (dx, dy)) in EDGES.iter().enumerate() {
                if occupied.contains(&(e.p, e.x.floor() as i32 + dx, e.y.floor() as i32 + dy)) {
                    continue;
                }
                c.scenery(935 + i, at, z, 1., 256);
                if !marked {
                    let (u, v) = CORNERS[i];
                    let (s, t) = CORNERS[(i + 1) % 4];
                    let x = (at.0 + (u * 0.62 + s * 0.38) * z).round() as i32;
                    let y = (at.1 + (v * 0.62 + t * 0.38 - 3.6) * z).round() as i32;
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
    fn shift_click_uses_the_visible_preview_then_stops_at_eight_fields() {
        let mut app = App::new();
        app.me = 4;
        app.start();
        for e in &mut app.game.entities {
            if e.p == 6 {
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
