// Clan signatures are decorative layers on the shared attack trajectories.
// Work in pixels at normal zoom, rotating the markings around the projectile
// while retaining the scene's upper-left light source.
use super::*;

const EDGE: u32 = 0x261a22;
const HONEY: u32 = 0xffc25e;
const CREAM: u32 = 0xfff3ce;

// Clip before rasterizing. Even a volley uses no extra buffers or RNG calls.
fn paint(
    c: &mut Canvas,
    (x, y): Pt,
    scale: f32,
    angle: f32,
    alpha: f32,
    pigment: impl Fn(f32, f32) -> Option<u32>,
) {
    let radius = 11. * scale;
    let (sin, cos) = angle.sin_cos();
    let (u, v) = (cos / scale, sin / scale);
    for row in ((y - radius) as i32).max(0)..=((y + radius) as i32).min(H - 1) {
        let dy = row as f32 - y;
        for col in ((x - radius) as i32).max(0)..=((x + radius) as i32).min(W - 1) {
            let dx = col as f32 - x;
            if let Some(ink) = pigment(u * dx + v * dy, u * dy - v * dx) {
                let i = (row * W + col) as usize;
                c.pixels[i] = blend(c.pixels[i], ink, (alpha * 255.) as u32);
            }
        }
    }
}

fn note(x: f32, y: f32) -> Option<u32> {
    let foot = (x + 2.5).powi(2) + (y + x * 0.21 - 5.).powi(2) * 1.7;
    let stem = (x.abs() - 1.).max(y - 5.).max(-8. - y);
    let flag = (x - 3.).abs().max((y + 6. - x * 0.6).abs() + 1.);
    if foot < 10. || stem < 0. || flag < 3. {
        Some(if y > 5. { 0xff95c8 } else { 0xffe2f5 })
    } else if foot < 21. || stem < 1.6 || flag < 4.5 {
        Some(0x331931)
    } else {
        None
    }
}

fn disc(x: f32, y: f32, sn: f32, cs: f32) -> Option<u32> {
    let v = y * 1.5;
    let r = x * x + v * v;
    if r > 93. {
        return None;
    }
    Some(if r > 69. || r < 3. {
        0x1b2446
    } else if !(10.0..61.0).contains(&r) || (v + x * 0.65).abs() < 0.9 {
        0xf9ffff
    } else {
        // Opposed, rotating bands of reflected light on a tilted disc.
        let a = x * cs - v * sn;
        let b = v * cs + x * sn;
        if a.abs() < b.abs() * 0.6 {
            0x78fcff
        } else if b.abs() < a.abs() * 0.6 {
            0xffdc68
        } else if a * b > 0. {
            0xff89e2
        } else {
            0x7794ff
        }
    })
}

// Return false for regular arrows. Towers, town centers and specialist
// crossbows always keep their conventional arrows or bolts.
pub(super) fn bow(c: &mut Canvas, p: usize, head: Pt, dir: Pt, t: f32, z: f32) -> bool {
    let scale = z.max(0.8);
    match p {
        0 => {
            // A bright core and two parallel cyan pulse rails.
            let tail = shift(head, dir, -17. * z);
            let perp = (-dir.1, dir.0);
            glow(c, head, 9. * z, 0x66fcef, 222.);
            for d in [-1.6, 1.6] {
                streak(c, shift(tail, perp, d * scale), head, 0x58eafa, 242.);
            }
            streak(c, tail, head, CREAM, 255.);
            glow(c, head, 3. * z, 0xffffff, 450.);
        }
        1 => {
            // A short, tapering tracer from the Marksman's rifle.
            streak(c, shift(head, dir, -24. * z), head, 0xf7ae54, 156.);
            streak(c, shift(head, dir, -8. * z), head, 0xfff8cf, 255.);
            glow(c, head, 5. * z, 0xffb557, 225.);
            glow(c, head, 2.6 * scale, 0xffffff, 388.);
        }
        3 => {
            glow(c, head, 10. * z, 0xff8ccc, 156.);
            paint(
                c,
                head,
                0.79 * scale,
                0.1 + 0.25 * (t * TAU).sin(),
                1.,
                note,
            );
        }
        4 => {
            let (sn, cs) = (t * TAU * 1.4).sin_cos();
            glow(c, head, 10. * z, 0x8accff, 156.);
            paint(c, head, 0.74 * scale, -0.33 + 0.2 * sn, 1., |x, y| {
                disc(x, y, sn, cs)
            });
        }
        _ => return false,
    }
    true
}

fn dough(x: f32, y: f32, lift: f32) -> Option<u32> {
    let r = x * x + y * y;
    if !(6.25..=87.).contains(&r) {
        return None;
    }
    if !(13.0..66.0).contains(&r) {
        return Some(0x5b2a17);
    }
    if [
        (5., -3.),
        (0., -6.),
        (-4., -4.),
        (-6., 1.),
        (-3., 5.),
        (3., 5.),
        (6., 1.),
    ]
    .iter()
    .any(|&(a, b)| (x - a).powi(2) * 0.55 + (y - b).powi(2) < 0.9)
    {
        return Some(CREAM);
    }
    Some(if lift < -4. {
        0xffd893
    } else if lift > 3. {
        0xbf5c1d
    } else {
        0xf19d39
    })
}

fn cookie(x: f32, y: f32) -> Option<u32> {
    let r = x * x + y * y;
    // Two little scallops where someone has already taken a bite.
    let bite = (x - 7.).powi(2) + (y.abs() - 2.).powi(2);
    if r > 85. || bite < 9. {
        return None;
    }
    if r > 64. || bite < 15. {
        return Some(0x512419);
    }
    if [
        (-2., -5.),
        (-5., 0.),
        (-1., 1.),
        (3., -3.),
        (2., 5.),
        (-4., 5.),
    ]
    .iter()
    .any(|&(a, b)| (x - a).powi(2) + (y - b).powi(2) < 2.45)
    {
        return Some(0x632a19);
    }
    Some(if r > 47. { 0xffdd8e } else { 0xe89542 })
}

fn peanut(x: f32, y: f32) -> Option<u32> {
    let r = (x.abs() - 3.).powi(2) + y * y;
    if r > 18. {
        return None;
    }
    Some(if r > 9. {
        0x592b19
    } else if y < -1. {
        CREAM
    } else if (x + y * 0.42).abs() % 3. < 1. {
        0xb66526
    } else {
        HONEY
    })
}

fn stone(x: f32, y: f32, hot: bool) -> Option<u32> {
    let (a, b) = (x.abs(), y.abs());
    let r = a.max(b).max((a + b) * 0.71);
    if r > 8.7 {
        return None;
    }
    if r > 7.4 {
        return Some(EDGE);
    }
    if hot {
        // A deep fissure with a pair of side branches on the Crag Titan's shot.
        let crack = (x - if y < 0. { y * 0.58 } else { -y * 0.31 })
            .abs()
            .min((y + 0.65 * x.abs() - 0.28 * x).abs());
        Some(if crack < 0.6 {
            0xffec92
        } else if crack < 1.45 {
            0xf05c1e
        } else if y < -1. + x * 0.26 {
            0x766071
        } else {
            0x3a283b
        })
    } else {
        // A rolled sleeping mat strapped across the summit stone.
        Some(if b < 3. && a < 6.8 {
            if b > 2. || (a - 3.4).abs() < 0.92 {
                0x46251d
            } else if y < 0. {
                HONEY
            } else {
                0xd57133
            }
        } else if x + y < -5. {
            0xd0d6b0
        } else if x + y > 3. {
            0x474354
        } else {
            0x8b93a4
        })
    }
}

// Fixed light from upper left. Only the pattern of dimples rolls in flight.
fn golf_ball(c: &mut Canvas, at: Pt, scale: f32, phase: f32, alpha: f32) {
    paint(c, at, scale, 0., alpha, |x, y| {
        let r2 = x * x + y * y;
        if r2 > 76. {
            return None;
        }
        let v = y + 7.;
        let u = x + phase + (v / 3.).floor() * 1.5;
        let dimple = (u.rem_euclid(3.) - 1.5).powi(2) + (v.rem_euclid(3.) - 1.5).powi(2);
        Some(if r2 > 58. {
            EDGE
        } else if x + y > 6. {
            0x8499ac
        } else if dimple < 0.75 {
            0xaabed0
        } else if x + y > 1. {
            0xd1e3ee
        } else {
            0xfffef6
        })
    });
}

// The pin marks the center of the commanded circle. Each round hits inside it,
// with staggered arrival and a small first bounce along the line of flight.
fn volley(c: &mut Canvas, center: Pt, radius: f32, t: f32, z: f32, alpha: f32) {
    let pole = (center.0, center.1 - 43. * z);
    streak(c, center, pole, CREAM, 250. * alpha);
    let scarlet = c.player_color(6);
    for row in 0..=(12. * z) as i32 {
        let f = row as f32 / (12. * z);
        let a = (pole.0, pole.1 + row as f32);
        let width = (1. - (2. * f - 1.).abs()) * 24. * z;
        streak(c, a, (a.0 + width, a.1), scarlet, 255. * alpha);
    }
    for i in 0..16 {
        let (sn, cs) = (2.4 * i as f32).sin_cos();
        let r = radius * 0.85 * ((i + 1) as f32 / 16.).sqrt();
        let target = (center.0 + cs * r, center.1 + sn * r * 0.515);
        let u = (t - (i * 7 % 16) as f32 * 0.024) / 0.34;
        if !(0.0..=1.8).contains(&u) {
            continue;
        }
        let height = if u < 1. {
            135. * (1. - u * u)
        } else {
            16. * ((u - 1.) * PI / 0.8).sin()
        };
        let at = (target.0 + (u - 1.) * 37. * z, target.1 - height * z);
        if u < 1. {
            streak(
                c,
                (at.0 - 4. * z, at.1 - 25. * u * z),
                at,
                PAPER,
                150. * alpha,
            );
        } else if u < 1.24 {
            flare(c, target, 9. * z, HONEY, alpha);
        }
        golf_ball(c, at, 0.66 * z, u * 13., alpha * ((1.8 - u) * 3.).min(1.));
    }
}

pub(super) fn siege(c: &mut Canvas, shot: &Strike, head: Pt, t: f32, z: f32) -> bool {
    let scale = z.max(0.78);
    let angle = t * TAU * 1.25;
    match shot.player {
        0 if !shot.catapult => {
            let (sn, cs) = angle.sin_cos();
            paint(c, head, scale, angle, 1., |x, y| {
                dough(x, y, (cs + sn) * x + (cs - sn) * y)
            });
        }
        2 => paint(c, head, scale, angle, 1., cookie),
        6 => golf_ball(c, head, scale, angle * 2., 1.),
        4 | 5 => paint(c, head, scale, angle, 1., |x, y| {
            stone(x, y, shot.player == 5)
        }),
        _ => return false,
    }
    true
}

pub(super) fn advance_peanut(c: &mut Canvas, pos: Pt, t: f32, z: f32) {
    paint(c, pos, 0.74 * z.max(0.85), t * 2. * TAU, 1., peanut);
}

// The hook curves back through the ring as Fish Hook reels enemies in.
fn hook(x: f32, y: f32) -> Option<u32> {
    let eye = (x - 5.).powi(2) + (y + 7.).powi(2);
    let arc = ((x * x + (y - 2.).powi(2)).sqrt() - 5.).abs();
    let width = if y > 2. {
        arc
    } else {
        (x - 5.).abs().min((x + 5.).abs().max(-y - 2.))
    };
    if eye < 1.4 || y < -7. && eye > 10. {
        return None;
    }
    Some(
        if width < 1. || eye < 6. || (x + 3.5).abs() + (y + 1.).abs() < 1.8 {
            0xffdd80
        } else if width < 2.4 || eye < 10. {
            EDGE
        } else {
            return None;
        },
    )
}
fn card(x: f32, y: f32) -> Option<u32> {
    let border = (x.abs() - 6.).max(y.abs() - 8.);
    Some(if border > 0. {
        return None;
    } else if border > -1.2 {
        HONEY
    } else if x.abs() * 1.4 + y.abs() < 4.8 {
        0xb0f7ff
    } else {
        0x39255f
    })
}
fn shell(x: f32, y: f32) -> Option<u32> {
    let rim = x * x + (y + 3.).powi(2) * 4.;
    let body = x * x + (y - 1.).powi(2) * 0.92;
    Some(if rim < 24. {
        0x5e3322
    } else if rim < 43. {
        CREAM
    } else if rim < 63. {
        EDGE
    } else if body > 58. || y < -3. {
        return None;
    } else if body > 40. {
        EDGE
    } else if x < -2. {
        0xcf7c37
    } else {
        0x934322
    })
}

pub(super) fn cast(c: &mut Canvas, owner: usize, center: Pt, radius: f32, t: f32, z: f32) {
    let alpha = (t * 10.).min(1.) * ((1. - t) * 2.5).clamp(0., 1.);
    if alpha <= 0. {
        return;
    }
    if owner == 6 {
        return volley(c, center, radius, t, z, alpha);
    }
    if owner == 2 {
        // Pride ribbons follow the back half of Bear Blitz, behind the action.
        for (j, col) in [0xfc686f, 0xffaf44, 0xffe76a, 0x65e696, 0x68c8ff, 0xd897ff]
            .into_iter()
            .enumerate()
        {
            let r = radius * 0.94 - j as f32 * 3. * z;
            let at = |i: f32| {
                let (sn, cs) = (PI + 0.12 + (PI - 0.24) * (t * 3.).min(1.) * i / 48.).sin_cos();
                (center.0 + cs * r, center.1 + sn * r * 0.515)
            };
            for i in 0..48 {
                streak(c, at(i as f32), at((i + 1) as f32), col, 222. * alpha);
            }
        }
        return;
    }
    let count = if owner == 5 { 5 } else { 8 };
    for i in 0..count {
        let phase = TAU * i as f32 / count as f32;
        let a = phase + t * 1.83;
        let (sn, cs) = a.sin_cos();
        let r = radius
            * if owner == 1 {
                0.93 * (1. - t).powi(2)
            } else {
                0.84 * (t * 3. + 0.34).min(1.)
            };
        let pos = (
            center.0 + cs * r,
            center.1 + sn * r * 0.515 - z * (11. + 6. * (phase + t * 12.).sin()),
        );
        match owner {
            0 => {
                let up = (t + phase / TAU).fract();
                let p = (center.0 + cs * radius * 0.32, center.1 - up * radius * 0.49);
                let r = ((4. + up * 5.) * z) as i32;
                c.oval(
                    p.0 as i32,
                    p.1 as i32,
                    r,
                    r,
                    0xadebd7,
                    (159. * alpha * (1. - up)) as u32,
                    true,
                );
                glow(
                    c,
                    (p.0 - 0.3 * r as f32, p.1 - 0.3 * r as f32),
                    2.6 * z,
                    CREAM,
                    212. * alpha * (1. - up),
                );
            }
            1 if t < 0.68 => paint(
                c,
                pos,
                1.16 * z,
                a - PI * 0.5,
                alpha * ((0.68 - t) * 5.).min(1.),
                hook,
            ),
            3 => paint(c, pos, 1.16 * z, cs * 0.32, alpha, note),
            4 => paint(c, pos, 1.2 * z, a + PI * 0.5, alpha, card),
            5 => paint(c, pos, 1.24 * z, sn * 0.36, alpha, shell),
            _ => {}
        }
    }
}

pub(super) fn climb(c: &mut Canvas, from: Pt, to: Pt, t: f32, z: f32) {
    let reach = (t / 0.43).min(1.).min((1. - t) / 0.26);
    let clip = along(from, to, reach);
    let at = |u: f32| {
        let mut p = along(from, clip, u);
        p.1 += z * (7. - 5. * reach) * 4. * u * (1. - u);
        p
    };
    for i in 0..8 {
        let (a, b) = (at(i as f32 / 8.), at((i + 1) as f32 / 8.));
        streak(c, (a.0, a.1 + 1.), (b.0, b.1 + 1.), EDGE, 217.);
        streak(c, a, b, HONEY, 247.);
    }
    paint(c, clip, 0.66 * z, -0.6, 1., |x, y| {
        let r = x * x + (y * 0.64).powi(2);
        Some(if !(4.0..28.).contains(&r) {
            return None;
        } else if !(8.0..20.).contains(&r) {
            EDGE
        } else if x > 1. {
            0xff6734
        } else {
            0xd3faff
        })
    });
    if reach >= 1. {
        flare(c, clip, 4. * z, 0xbffbff, 0.64);
    }
}
