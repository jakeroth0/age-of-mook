// Deterministic in-engine recording. The initial pieces and camera are staged.
// Orders, gathering, construction, targeting, timing and damage use normal play.
use super::*;
use std::f32::consts::FRAC_1_SQRT_2;
use std::io::{self, Write};

const FRAMES: usize = 180;
const NEUTRAL: usize = 6;
const SHOTS: [&str; 16] = [
    "fields",
    "woods",
    "shelter",
    "plans",
    "gatehouse",
    "breach",
    "crown",
    "village",
    "build",
    "relic",
    "march",
    "charge",
    "battle",
    "clash",
    "siege",
    "finale",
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
        // Camera axes rotate the grid 45 degrees. Two-unit camera offsets
        // overlap square plots. Require the actual placement path for farms.
        if k == Farm {
            let (x, y) = self.point(u, v);
            let (a, b) = g.farm_site(p, x, y).expect("clear farm in capture");
            return g.spawn(p, k, a, b) as u32;
        }
        let (x, y) = self.point(u, v);
        assert!((0.0..80.0).contains(&x) && (0.0..80.0).contains(&y));
        g.spawn(p, k, x, y) as u32
    }
    fn scenery(self, g: &mut Game, p: usize, layout: &[(Kind, f32, f32)]) {
        for &(k, x, y) in layout {
            self.put(
                g,
                if matches!(k, Food | Gold | Wood | Post | Relic | Stone | Deer) {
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
        "fields" | "plans" => 3,
        "woods" => 4,
        "crown" | "gatehouse" | "shelter" => 5,
        "breach" => 0,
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
        "village" | "build" | "shelter" | "plans" => home(app.me),
        "fields" | "woods" | "gatehouse" | "breach" | "crown" => Site(39.5, 39.5),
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
        "fields" => {
            // Use the player's mill placement routine. The three rings share long
            // borders. Villagers still walk to each farm and earn food in play.
            for (mx, my) in [(35.5, 40.5), (41.5, 40.5), (41.5, 34.5)] {
                g.spawn(me, Mill, mx, my);
                for j in 0..8 {
                    let (x, y) = g.farm_site(me, mx, my).expect("Clear mill ring");
                    let plot = g.spawn(me, Farm, x, y) as u32;
                    if j % 2 == 0 || j == 3 {
                        let worker =
                            g.spawn(me, Worker, mx + (x - mx) * 0.32, my + (y - my) * 0.32) as u32;
                        s.aim(g, worker, plot)
                    }
                }
            }
            s.scenery(
                g,
                me,
                &[
                    (House, -7.6, -5.4),
                    (House, -1., -6.5),
                    (Blacksmith, 9.8, -5.8),
                    (Lumber, 11.5, -2.3),
                    (Tower, -10., -3.6),
                    (Market, 8.3, 3.4),
                    (House, -7.4, 1.7),
                    (House, -5.7, 3.1),
                    (House, -8.8, 4.1),
                    (House, -6.8, 5.6),
                    (Post, -12., -6.),
                ],
            );
            for (x, y) in [
                (-12., 0.),
                (12., -1.),
                (-8., -9.),
                (10., -10.),
                (-12., 8.),
                (12., 8.),
                (-0.5, -9.5),
            ] {
                s.trees(g, x, y, 13)
            }
            let post = g.entities.iter().find(|e| e.kind == Post).unwrap().id;
            for i in 0..3 {
                let id = s.put(g, me, Trader, 6. + i as f32, 4.5 + i as f32 * 0.7);
                s.aim(g, id, post);
            }
            for i in 0..7 {
                let id = s.put(g, me, Rider, -9. - i as f32 * 1.19, 7.7 - i as f32 * 0.19);
                s.advance(g, id, 13., 7.1, false);
            }
        }
        "woods" => {
            s.scenery(
                g,
                me,
                &[
                    (Mill, -5., -2.),
                    (Lumber, -7.3, 1.5),
                    (Mine, 5.7, -3.75),
                    (Stone, 5.05, -1.7),
                    (Stone, 6., -1.),
                    (Stone, 7., -2.),
                    (House, -7., -4.8),
                ],
            );
            for (x, y, n) in [
                (-8.5, -2., 13),
                (9., 0., 20),
                (-2., -7., 20),
                (5., -7., 14),
                (-8., 6., 12),
                (9., 6., 11),
            ] {
                s.trees(g, x, y, n);
            }
            let buck = s.put(g, NEUTRAL, Deer, 1.2, 0.);
            for (x, y) in [(3., 1.9), (2.6, -1.7), (4.4, 2.), (2.9, 3.9)] {
                s.put(g, NEUTRAL, Deer, x, y);
            }
            let hunter = s.put(g, me, Worker, -5., 0.6);
            s.aim(g, hunter, buck);
            let rock = g
                .entities
                .iter()
                .filter(|e| e.kind == Stone)
                .next_back()
                .unwrap()
                .id;
            for i in 0..3 {
                let id = s.put(g, me, Worker, 0.8 + i as f32 * 0.8, -4.2);
                s.aim(g, id, rock)
            }
            let rider = s.put(g, me, Scout, -8., 4.7);
            s.advance(g, rider, 11., 4.8, false);
        }
        "shelter" => {
            let tc = g
                .entities
                .iter()
                .find(|e| e.p == me && e.kind == Keep)
                .unwrap()
                .id;
            app.selected.push(tc);
            s.scenery(
                g,
                me,
                &[
                    (House, -4., -2.5),
                    (House, -6., -2.9),
                    (House, 4.9, 2.6),
                    (Range, -6.3, 5.9),
                    (Blacksmith, 2., -5.),
                ],
            );
            for (dx, dy) in [(-2., 0.), (0., 0.), (2., 0.), (-2., 2.), (0., 2.)] {
                g.spawn(me, Farm, s.0 + dx, s.1 + 6. + dy);
            }
            for i in 0..7 {
                let v = -3.6 + i as f32 * 1.17;
                let id = s.put(g, me, Worker, 5. + 0.42 * (i % 3) as f32, v);
                s.aim(g, id, tc);
            }
            for i in 0..8 {
                let id = s.put(g, 2, Rider, 15.8 + (i % 3) as f32, -4. + 1.2 * i as f32);
                s.aim(g, id, tc)
            }
        }
        "plans" => {
            g.players[me].age = 1;
            g.players[me].food = 420;
            g.players[me].wood = 265;
            g.players[me].gold = 240;
            s.scenery(g, me, &[(Range, 5., -0.2)]);
            g.spawn(me, Mill, s.0 - 5., s.1 + 2.);
            for (dx, dy) in [(0., 2.), (2., 2.), (0., 4.)] {
                g.spawn(me, Farm, s.0 - 5. + dx, s.1 + 2. + dy);
            }
            app.selected.push(
                g.entities
                    .iter()
                    .find(|e| e.kind == Keep && e.p == me)
                    .unwrap()
                    .id,
            );
        }
        "gatehouse" | "breach" => {
            let defend = 5;
            let mut target = 0;
            for j in -14..=14 {
                let k = if j == 0 { StoneGate } else { Wall };
                let id = g.spawn(defend, k, s.0, s.1 + j as f32) as u32;
                if j == 0 {
                    target = id
                }
            }
            s.scenery(
                g,
                defend,
                &[
                    (Castle, 5.2, -1.3),
                    (Tower, -2.6, -5.7),
                    (Tower, 7.3, 3.1),
                    (Blacksmith, 9.5, -1.),
                    (House, 2.6, -5.),
                    (House, 4.7, -6.1),
                    (House, 7., -5.9),
                ],
            );
            for (x, y) in [(-12., -6.7), (10.9, -6.9), (-12., 7.8), (3.8, 10.)] {
                s.trees(g, x, y, 15)
            }
            if shot == "gatehouse" {
                for i in 0..11 {
                    let from = (s.0 + 3.6 + 1.3 * i as f32, s.1);
                    let id = g.spawn(defend, Rider, from.0, from.1);
                    g.order_for(defend, &[id as u32], s.0 - 12., s.1, None, false)
                        .unwrap();
                }
            } else {
                for i in 0..4 {
                    let id = s.put(g, me, Siege, -10.9 - i as f32 * 0.72, -4.3 + 2.3 * i as f32);
                    s.aim(g, id, target);
                }
                for i in 0..3 {
                    let (x, y) = s.point(-4.8 - i as f32 * 1.95, 1.8 + i as f32 * 1.75);
                    let id = g.spawn_specialist(me, crate::sim::Variant::Ram, x, y);
                    s.aim(g, id as u32, target);
                }
                for i in 0..8 {
                    let depth = -3. + 0.92 * i as f32;
                    let id = s.put(g, defend, Archer, 3.2 - depth, depth);
                    s.advance(g, id, -8., 1., true);
                }
            }
        }
        "crown" => {
            g.players[me].age = 4;
            g.objectives = true;
            s.scenery(
                g,
                me,
                &[
                    (Monument, 0., 0.3),
                    (University, -5., -2.7),
                    (Castle, 5., -3.),
                    (House, -8., -1.5),
                    (House, -1.8, -5.4),
                    (House, 1.8, -5.7),
                    (House, 8.4, -1.2),
                ],
            );
            for (x, y) in [(-9., 6.), (11., 1.), (-12., -3.), (5.8, -10.), (-7., -9.)] {
                s.trees(g, x, y, 20)
            }
            for side in [-1., 1.] {
                for i in 0..6 {
                    let (x, y) = s.point(side * (2.45 + i as f32 * 0.82), 3.2);
                    g.spawn_specialist(me, crate::sim::Variant::Guard, x, y);
                    let (x, y) = s.point(side * (2.7 + i as f32 * 0.82), 2.);
                    g.spawn_specialist(me, crate::sim::Variant::Crossbow, x, y);
                }
            }
            for i in 0..8 {
                let id = s.put(
                    g,
                    me,
                    Rider,
                    -8. - i as f32 * 1.41,
                    6. + (i % 2) as f32 * 1.2,
                );
                s.advance(g, id, 14., 6., false)
            }
        }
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
            "fields" => (-1.3 + 3.6 * ease, 0.65, 1.36),
            "woods" => (-1.7 + 4.6 * ease, 0.8, 1.98),
            "shelter" => (1.6 + 1.4 * ease, 0.3, 1.41),
            "plans" => (0., 0.4, 1.36),
            "breach" => (-3.5 + 2.7 * ease, 0., 1.48),
            "gatehouse" => (2.6 - 3.8 * ease, 0.35, 1.62),
            "crown" => (0., 1.8 - 0.8 * ease, 1.45 + 0.12 * ease),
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
        let clean = !matches!(shot, "build" | "battle" | "shelter" | "plans");
        self.cam = s.point(u, v - (if clean { 50. / z } else { 0. } + 16.) / 24.);
        if shot == "plans" {
            if frame == 12 {
                self.action(Tree);
            }
            if (12..115).contains(&frame) {
                self.pos = (375 + ((frame - 12) * 5).min(233) as i32, 225);
            }
            if frame == 115 {
                self.action(Plan(0));
                self.pos = (-1, -1);
            }
        }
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
            if matches!(shot, "build" | "battle" | "shelter" | "plans") {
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
            let plots: Vec<_> = app
                .game
                .entities
                .iter()
                .filter(|e| e.kind == Farm)
                .collect();
            for (n, plot) in plots.iter().enumerate() {
                assert_eq!((plot.x.fract(), plot.y.fract()), (0.5, 0.5), "{shot}");
                for neighbor in &plots[..n] {
                    assert!(
                        (plot.x - neighbor.x).abs() >= 2. || (plot.y - neighbor.y).abs() >= 2.,
                        "overlapping plots in {shot}"
                    );
                }
            }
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
            if shot != "plans" {
                assert_eq!(g.tick, 60, "{shot} stopped before the end of its take");
            }
            assert!(g.players[app.me].pop <= g.players[app.me].cap);
            match shot {
                "fields" => assert!(g.entities.iter().filter(|e| e.kind == Farm).count() >= 20),
                "woods" => assert!(g.entities.iter().any(|e| e.kind == Deer && e.hunted)),
                "shelter" => assert!(g.entities.iter().any(|e| e.kind == Keep && e.garrison == 7)),
                "plans" => assert!(g
                    .entities
                    .iter()
                    .any(|e| e.kind == Keep && e.queue.iter().any(|j| j.choice == Some(0)))),
                "gatehouse" => assert!(g
                    .entities
                    .iter()
                    .any(|e| e.p == 5 && e.kind == Rider && e.x < site.0 && e.y == site.1)),
                "breach" => assert!(g
                    .entities
                    .iter()
                    .any(|e| e.kind == StoneGate && e.hp < e.max_hp)),
                "crown" => assert!(g.entities.iter().any(|e| e.kind == Monument)),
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
