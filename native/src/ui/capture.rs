// Deterministic in-engine recording. The initial pieces and camera are staged.
// Orders, gathering, construction, targeting, timing and damage use normal play.
use super::*;
use std::f32::consts::FRAC_1_SQRT_2;
use std::io::{self, Write};

const FRAMES: usize = 180;
const NEUTRAL: usize = 6;
const SHOTS: [&str; 9] = [
    "village", "build", "relic", "march", "charge", "battle", "clash", "siege", "finale",
];

// Set dressing and camera paths are specified along the two projected axes,
// in world units. Entities always use the regular game's isometric coordinates.
#[derive(Clone, Copy)]
struct Site(f32, f32);
impl Site {
    fn point(self, u: f32, v: f32) -> (f32, f32) {
        (
            self.0 + (u + v) * FRAC_1_SQRT_2,
            self.1 + (v - u) * FRAC_1_SQRT_2,
        )
    }
    fn put(self, g: &mut Game, p: usize, k: Kind, u: f32, v: f32) -> u32 {
        let (x, y) = self.point(u, v);
        assert!((0.0..80.0).contains(&x) && (0.0..80.0).contains(&y));
        g.spawn(p, k, x, y) as u32
    }
    fn scenery(self, g: &mut Game, p: usize, layout: &[(Kind, f32, f32)]) {
        for &(k, x, y) in layout {
            self.put(
                g,
                if k as usize >= Food as usize {
                    NEUTRAL
                } else {
                    p
                },
                k,
                x,
                y,
            );
        }
    }
    fn trees(self, g: &mut Game, u: f32, v: f32, n: usize) {
        for i in 0..n {
            let t = i as f32 * 2.4;
            let r = (i as f32).sqrt() * 0.87;
            self.put(g, NEUTRAL, Wood, u + r * t.cos(), v + r * t.sin());
        }
    }
    fn advance(self, g: &mut Game, id: u32, u: f32, v: f32, attack: bool) {
        let (x, y) = self.point(u, v);
        let p = g.entities[id as usize].p;
        g.order_for(p, &[id], x, y, None, attack).unwrap();
    }
    fn aim(self, g: &mut Game, id: u32, target: u32) {
        let (x, y) = (g.entities[target as usize].x, g.entities[target as usize].y);
        let p = g.entities[id as usize].p;
        g.order_for(p, &[id], x, y, Some(target), false).unwrap();
    }
}

fn setup(app: &mut App, shot: &str) -> Site {
    app.me = match shot {
        "build" => 4,
        "siege" | "finale" => 0,
        "relic" => 5,
        "battle" => 3,
        _ => 1,
    };
    app.mode = match shot {
        "finale" => 1,
        "build" => 3,
        _ => 0,
    };
    app.start();
    app.until = 0.;
    app.tip.clear();
    app.selected.clear();
    let g = &mut app.game;
    // The first entities are the starting towns. Replace just the appended
    // randomized neutral wilderness with per-shot groves and trading posts.
    g.entities
        .truncate(g.entities.iter().rposition(|e| e.p != NEUTRAL).unwrap() + 1);
    let home = |p| {
        let keep = g
            .entities
            .iter()
            .find(|e| e.p == p && e.kind == Keep)
            .unwrap();
        Site(keep.x, keep.y)
    };
    let s = match shot {
        "village" | "build" => home(app.me),
        "siege" => home(1),
        "march" => Site(21., 59.),
        "relic" => Site(24., 38.),
        "battle" => Site(27., 27.),
        "charge" => Site(22., 40.),
        "clash" => Site(40., 30.),
        "finale" => Site(40., 40.),
        _ => unreachable!(),
    };
    let me = app.me;
    if shot != "build" {
        for player in &mut g.players {
            player.age = 3;
        }
    }
    match shot {
        "village" => {
            s.scenery(
                g,
                me,
                &[
                    (Mill, -6., -4.5),
                    (House, -2.7, -4.),
                    (House, -0.65, -5.6),
                    (House, 1.5, -5.4),
                    (Market, -7., 3.1),
                    (Tower, 7., 3.35),
                    (Mine, 3.45, 6.3),
                    (Lumber, 2.65, -2.85),
                    (Post, 9., 6.1),
                    (Barracks, -2.6, -8.),
                    (House, -5.15, 8.2),
                ],
            );
            s.trees(g, -9., -4., 15);
            s.trees(g, 8., -6., 12);
            s.trees(g, -9., 10., 14);
            let post = g.entities.iter().find(|e| e.kind == Post).unwrap().id;
            for k in 0..4 {
                let start = -6.8 + 3.1 * k as f32;
                let id = s.put(g, me, Trader, start, 4. + k as f32 * 0.45);
                s.aim(g, id, post)
            }
            for (k, u, v) in [
                (Wood, 0., 1.5),
                (Gold, -1., 1.4),
                (Food, 1., 1.2),
                (Food, 2.4, 2.),
                (Wood, -3., 2.),
            ] {
                let id = s.put(g, me, Worker, u, v);
                let node = g
                    .entities
                    .iter()
                    .filter(|e| e.kind == k)
                    .min_by_key(|e| ((e.x - s.0).powi(2) + (e.y - s.1).powi(2)) as i32)
                    .unwrap()
                    .id;
                s.aim(g, id, node)
            }
            for i in 0..4 {
                let v = 8.8 + i as f32 * 0.5;
                let rider = s.put(g, me, Rider, -10. - i as f32 * 1.2, v);
                s.advance(g, rider, 15., 1. + i as f32 * 0.5, false);
            }
        }
        "build" => {
            s.scenery(
                g,
                me,
                &[
                    (House, -2.6, -4.1),
                    (House, -0.5, -4.5),
                    (Mill, -7., -2.5),
                    (Lumber, 3., -5.5),
                ],
            );
            s.trees(g, -9.2, 2., 8);
            s.trees(g, 9.5, 6., 9);
            for i in 0..4 {
                let id = s.put(g, me, Worker, -1.6 + i as f32 * 0.85, 3.8);
                app.selected.push(id)
            }
            app.cursor = Some(Build(Barracks));
        }
        "relic" => {
            s.scenery(
                g,
                me,
                &[
                    (Monastery, -5., 0.),
                    (House, -7.8, -2.),
                    (Tower, -2., -4.1),
                    (House, -5., -5.2),
                    (Gold, 6., 1.),
                    (Gold, 6.9, 1.4),
                ],
            );
            s.trees(g, -9., 3.9, 12);
            s.trees(g, 5.6, -5.4, 19);
            s.trees(g, 7.7, 8., 14);
            let can = s.put(g, NEUTRAL, Relic, 3., 3.);
            let monk = s.put(g, me, Monk, -4.25, 2.);
            s.aim(g, monk, can);
            for i in 0..3 {
                let v = 5. + i as f32 * 1.1;
                let id = s.put(g, me, Spear, -7. - i as f32 * 1.4, v);
                s.advance(g, id, 12., v - 1., false);
            }
        }
        "march" => {
            s.scenery(
                g,
                me,
                &[
                    (Stable, -3., -6.5),
                    (Barracks, 1., -6.5),
                    (Tower, 4.2, -6.),
                    (House, -6., -6.),
                    (Mill, 13., -5.6),
                    (House, 15., -6.),
                    (House, 17.2, -6.3),
                    (Tower, 22., -5.),
                ],
            );
            for (u, v, n) in [
                (-5., 8., 18),
                (5., 10.7, 14),
                (10., -8.5, 14),
                (20., 10.6, 19),
                (24., -7., 14),
            ] {
                s.trees(g, u, v, n);
            }
            for (k, u, n) in [
                (Siege, -4., 4),
                (Archer, -2.5, 8),
                (Archer, -1.2, 8),
                (Spear, 0., 8),
                (Spear, 1.2, 8),
                (Rider, 2.8, 6),
                (Rider, 4.4, 6),
            ] {
                for i in 0..n {
                    let v = (i as f32 - (n - 1) as f32 * 0.5)
                        * if n == 4 {
                            2.15
                        } else if n == 6 {
                            1.7
                        } else {
                            1.33
                        };
                    let id = s.put(g, me, k, u - v * 0.18, v);
                    s.advance(g, id, 30. - v * 0.18, v, false)
                }
            }
        }
        "charge" => {
            // A shallow wedge of lancers rides up the road into two ranks of bows.
            let foe = 4;
            s.scenery(
                g,
                foe,
                &[
                    (Range, 6.4, -4.3),
                    (Tower, 9.3, -3.9),
                    (House, 9.6, -1.5),
                    (House, 8.9, 7.6),
                ],
            );
            for (u, v, n) in [
                (-10., -11., 11),
                (-4., -10., 12),
                (-7., 5.9, 14),
                (1., -8., 13),
                (-1.6, 8., 13),
                (6., 12., 12),
            ] {
                s.trees(g, u, v, n)
            }
            for i in -3..=3 {
                let lane = i as f32 * 1.48;
                let defender = s.put(g, foe, Archer, 4.6 - lane * 0.18, 1.65 + lane);
                let rear = s.put(g, foe, Archer, 6.15 - lane * 0.18, 2.2 + lane);
                s.advance(g, defender, -8., lane - 2., true);
                s.advance(g, rear, -6., lane - 1., true);
                let front = -4.8 - lane.abs() * 0.62;
                for u in [front, front - 2.] {
                    let id = s.put(g, me, Rider, u, lane + u * 0.36);
                    s.aim(g, id, if u == front { defender } else { rear })
                }
            }
        }
        "battle" | "clash" => {
            let hud = shot == "battle";
            let foe = if hud { 5 } else { 2 };
            if hud {
                // Forward scouts on both flanks keep the enemy advance in sight.
                for v in [-12.5, 12.5] {
                    let sc = s.put(g, me, Scout, 10., v);
                    s.advance(g, sc, 5.5, v, false);
                }
                // The HUD shot should have several home production sites and a base.
                let keep = g
                    .entities
                    .iter()
                    .find(|e| e.p == me && e.kind == Keep)
                    .unwrap();
                Site(keep.x, keep.y).scenery(
                    g,
                    me,
                    &[(Stable, 2., 6.), (Range, -4., 6.), (Barracks, -2., 10.)],
                );
            }
            s.scenery(
                g,
                foe,
                &[(Tower, 10., -5.5), (Stable, 13., 1.), (House, 8.4, -7.1)],
            );
            for (u, v, n) in [(-6., -8., 13), (7., 9., 15), (-9., 7.8, 15), (4., -9.8, 9)] {
                s.trees(g, u, v, n);
            }
            for (p, side) in [(me, -1.), (foe, 1.)] {
                for (line, k, n) in [(0, Rider, 5), (1, Spear, 8), (2, Archer, 8), (3, Archer, 6)] {
                    for i in 0..n {
                        let v =
                            (i as f32 - (n - 1) as f32 * 0.5) * if n == 5 { 2.32 } else { 1.39 };
                        let u = (if hud { 4.4 } else { 3.15 }) + line as f32 * 1.28 + 0.1 * v.abs();
                        let id = s.put(g, p, k, side * u, v + side * 0.35);
                        s.advance(g, id, -10. * side, v, true);
                        if hud && p == me && k == Rider {
                            app.selected.push(id)
                        }
                    }
                }
            }
        }
        "siege" => {
            let keep = g
                .entities
                .iter()
                .find(|e| e.p == 1 && e.kind == Keep)
                .unwrap()
                .id;
            s.scenery(
                g,
                1,
                &[
                    (House, -1.6, -4.2),
                    (House, 0.7, -5.),
                    (House, 2.5, -5.2),
                    (Stable, 4., 4.),
                    (Tower, -2.5, 5.),
                ],
            );
            s.trees(g, -11., -8.9, 19);
            s.trees(g, -10.8, 10., 18);
            for (i, &lane) in [2.3f32, -3.6, 4.3, -1.7, 0.25, -5.45].iter().enumerate() {
                let r = 11.93 + i as f32 * 0.85;
                let id = s.put(g, me, Siege, -(r * r - lane * lane).sqrt(), lane);
                s.aim(g, id, keep)
            }
            for i in 0..8 {
                let v = if i % 2 == 0 { 5.9 } else { -6.1 };
                let id = s.put(g, me, Rider, -14. - (i / 2) as f32 * 1.85, v);
                s.advance(g, id, 5., v, true)
            }
            for i in 0..5 {
                let id = s.put(g, 1, Spear, -2., i as f32 * 1.5 - 3.);
                s.advance(g, id, -16., i as f32 * 1.5 - 3., true)
            }
        }
        "finale" => {
            for (u, v, n) in [
                (-12., -13., 14),
                (13., 13., 15),
                (-12., 12.5, 11),
                (10., -15., 15),
            ] {
                s.trees(g, u, v, n);
            }
            for p in 0..6 {
                let side = if p < 3 { -1. } else { 1. };
                let lane = (p % 3) as f32 * 8. - 8.;
                for (k, x, n) in [
                    (Rider, 4., 4),
                    (Spear, 5.9, 5),
                    (Archer, 8., 5),
                    (Siege, 10., 2),
                ] {
                    for i in 0..n {
                        let v = lane
                            + (i as f32 - (n - 1) as f32 * 0.5) * if n == 2 { 3. } else { 1.24 };
                        let id = s.put(g, p, k, side * (x + lane.abs() * 0.08), v);
                        s.advance(g, id, -11. * side, v, true)
                    }
                }
            }
        }
        _ => unreachable!(),
    }
    // Provide housing for pre-positioned troops, including the HUD's counter.
    for p in 0..6 {
        if let Some(keep) = g.entities.iter().find(|e| e.p == p && e.kind == Keep) {
            let town = Site(keep.x, keep.y);
            let count = g
                .entities
                .iter()
                .filter(|e| e.p == p && e.kind == House)
                .count();
            let need = g.players[p].pop.saturating_sub(14).div_ceil(8);
            for i in count..need {
                town.put(g, p, House, i as f32 * 2.1 - 5., -8.5);
            }
            g.players[p].cap = 14 + 8 * count.max(need);
        }
    }
    app.discover();
    s
}

impl App {
    fn record_frame(&mut self, shot: &str, s: Site, frame: usize) {
        let t = frame as f32 / 30.;
        let f = frame as f32 / (FRAMES - 1) as f32;
        let ease = f * f * (3. - 2. * f);
        let (u, v, z) = match shot {
            "village" => (-2.3 + 4.35 * ease, 1. + 0.65 * ease, 1.34 + 0.38 * ease),
            "build" => (1.25, 0.7, 1.34),
            "relic" => (-1.3 + 2.2 * (t * 0.52).sin(), 1.3, 1.7),
            "march" => (t * 2.92 + 0.85, 0., 1.69 - 0.51 * ease),
            "battle" => (0., 0., 1.16),
            "charge" => {
                // Track the leading riders, easing out as they meet the archers.
                let u = -6.5 + 3.61 * t.min(2.1) + 2.3 * (1. - (-1.57 * (t - 2.1).max(0.)).exp());
                (u, u * 0.36, 2.)
            }
            "clash" => (-0.4 + 1.1 * ease, 0., 1.65 + 0.35 * ease),
            "siege" => (-7.2 + 2.3 * ease, 0., 1.33 + 0.2 * ease),
            "finale" => (0., 0., 1.07 - 0.12 * ease),
            _ => unreachable!(),
        };
        self.zoom = z;
        let clean = !matches!(shot, "build" | "battle");
        self.cam = s.point(u, v - (if clean { 50. / z } else { 0. } + 16.) / 24.);
        if shot == "build" {
            let target = (s.0 + 4., s.1);
            if frame < 21 {
                self.pos = self.project(target.0, target.1);
            }
            if frame == 21 {
                self.command_at(target, None);
                self.pos = (-1, -1);
            }
            if frame == 135 {
                let site = self
                    .game
                    .entities
                    .iter()
                    .find(|e| e.kind == Barracks && e.p == self.me && e.progress == 1.)
                    .unwrap();
                self.selected = vec![site.id];
                self.action(Train(Spear))
            }
        }
        if shot == "battle" && frame == 5 {
            self.cursor = Some(Attack);
            self.command_at(s.point(6., 0.), None)
        }
        if shot == "battle" && frame == 54 {
            self.cursor = Some(Power);
            self.command_at(s.point(2.2, 0.), None)
        }
        self.update(1. / 30.);
        if clean {
            self.seen.fill(2);
        }
    }

    // RGB24 frames to stdout. --still advances the same ticks and orders as a full take.
    pub(crate) fn capture(
        &mut self,
        c: &mut Canvas,
        shot: &str,
        still: Option<usize>,
    ) -> io::Result<()> {
        if !SHOTS.contains(&shot) || still.is_some_and(|n| n >= FRAMES) {
            return Err(io::Error::new(
                io::ErrorKind::InvalidInput,
                format!("Choose a shot from {SHOTS:?} and a frame in 0..{FRAMES}"),
            ));
        }
        let s = setup(self, shot);
        let mut stdout = io::BufWriter::with_capacity((W * H * 3) as usize, io::stdout().lock());
        let mut rgb = vec![0u8; (W * H * 3) as usize];
        for f in 0..=still.unwrap_or(FRAMES - 1) {
            self.record_frame(shot, s, f);
            if still.is_some_and(|k| k != f) {
                continue;
            }
            if matches!(shot, "build" | "battle") {
                self.render(c)
            } else {
                self.clean_field(c)
            }
            for (out, &px) in rgb.chunks_exact_mut(3).zip(&c.pixels) {
                out.copy_from_slice(&px.to_be_bytes()[1..])
            }
            stdout.write_all(&rgb)?;
        }
        stdout.flush()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    // Staged takes should continue to exercise the real orders after tuning changes.
    #[test]
    fn takes_follow_simulation_and_hit_story_beats() {
        for shot in SHOTS {
            let mut app = App::new();
            let site = setup(&mut app, shot);
            let mut weapons = [false; 6];
            let mut attackers = [false; 6];
            for frame in 0..FRAMES {
                app.record_frame(shot, site, frame);
                for fx in &app.game.strikes {
                    attackers[fx.player] = true;
                    if military(fx.weapon) {
                        weapons[fx.weapon as usize] = true
                    }
                }
            }
            let g = &app.game;
            assert_eq!(g.tick, 60, "{shot} stopped before the end of its take");
            assert!(g.players[app.me].pop <= g.players[app.me].cap);
            match shot {
                "build" => assert!(g.entities.iter().any(|e| {
                    e.p == app.me && e.kind == Barracks && e.queue.iter().any(|j| j.kind == Spear)
                })),
                "relic" => assert_eq!(g.players[app.me].relics, 1),
                "march" => assert!(
                    g.entities
                        .iter()
                        .filter(|e| e.p == app.me && e.moving)
                        .count()
                        >= 40
                ),
                "battle" => assert!(g.players[app.me].cooldown > 0),
                "village" => assert!(g
                    .entities
                    .iter()
                    .any(|e| e.p == app.me && e.kind == Trader && e.moving)),
                "charge" | "clash" => assert!(weapons[Rider as usize] && weapons[Archer as usize]),
                "siege" => assert!(weapons[Siege as usize] && g.players[1].dead),
                "finale" => assert!(attackers.into_iter().all(|fired| fired)),
                _ => unreachable!(),
            }
        }
    }
}
