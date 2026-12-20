// Native battle animation. Use fractional simulation ticks so all motion,
// including drifting smoke, follows the speed control and freezes on pause.
use super::*;
#[path = "faultfire.rs"]
mod faultfire;
#[path = "munitions.rs"]
mod munitions;
use crate::sim::Strike;
use std::f32::consts::{PI, TAU};
type Pt = (f32, f32);

fn point((x, y): (i32, i32)) -> Pt {
    (x as f32, y as f32)
}
fn along(a: Pt, b: Pt, t: f32) -> Pt {
    (a.0 + (b.0 - a.0) * t, a.1 + (b.1 - a.1) * t)
}
fn shift(a: Pt, d: Pt, l: f32) -> Pt {
    (a.0 + d.0 * l, a.1 + d.1 * l)
}
fn direction(a: Pt, b: Pt) -> Pt {
    let d = (b.0 - a.0, b.1 - a.1);
    let mag = (d.0 * d.0 + d.1 * d.1).sqrt().max(0.1);
    (d.0 / mag, d.1 / mag)
}
fn onscreen(a: Pt, pad: f32) -> bool {
    a.0 > -pad && a.0 < W as f32 + pad && a.1 > -pad && a.1 < H as f32 + pad
}

// Soft, clipped falloff for dust and light, with no texture allocation.
fn glow(c: &mut Canvas, (x, y): Pt, radius: f32, col: u32, energy: f32) {
    let r = radius.max(1.);
    let inv = 1. / (r * r);
    for v in ((y - r) as i32).max(0)..=((y + r) as i32).min(H - 1) {
        let rest = 1. - (v as f32 - y).powi(2) * inv;
        for u in ((x - r) as i32).max(0)..=((x + r) as i32).min(W - 1) {
            let t = rest - (u as f32 - x).powi(2) * inv;
            if t > 0. {
                let px = &mut c.pixels[(v * W + u) as usize];
                *px = blend(*px, col, (energy * t * t) as u32);
            }
        }
    }
}
fn streak(c: &mut Canvas, a: Pt, b: Pt, col: u32, alpha: f32) {
    let n = (a.0 - b.0).abs().max((a.1 - b.1).abs()).ceil().max(1.) as i32;
    for i in 0..=n {
        let (x, y) = along(a, b, i as f32 / n as f32);
        let (x, y) = (x.round() as i32, y.round() as i32);
        if inside((0, 0, W, H), (x, y)) {
            let px = &mut c.pixels[(y * W + x) as usize];
            *px = blend(*px, col, alpha as u32);
        }
    }
}
fn flare(c: &mut Canvas, p: Pt, r: f32, col: u32, a: f32) {
    glow(c, p, r * 1.5, col, 136. * a);
    for axis in [(1., 0.), (0., 1.5)] {
        streak(c, shift(p, axis, -r), shift(p, axis, r), PAPER, 190. * a)
    }
    glow(c, p, 2.6, PAPER, 360. * a);
}

// Deterministic launch angles and ballistic trajectories. No calls to sim RNG.
fn spray(c: &mut Canvas, center: Pt, t: f32, spread: f32, seed: f32, fragments: bool) {
    if !(0.0..1.0).contains(&t) {
        return;
    }
    let count = if fragments { 13 } else { 6 };
    for k in 0..count {
        let theta = seed + k as f32 * 2.4;
        let power = 0.62 + ((k * 7) % 13) as f32 * 0.042;
        let offset = (theta.cos() * power, 0.78 * theta.sin() * power - 0.75);
        let at = |f: f32| {
            let mut p = shift(center, offset, f * spread);
            p.1 += f * f * spread;
            p
        };
        let p = at(t);
        let alpha = 255. * (1. - t * t);
        if fragments && k % 3 == 0 {
            c.oval(p.0 as i32, p.1 as i32, 2, 1, 0x3d2b22, alpha as u32, false);
        } else {
            streak(c, at((t - 0.19).max(0.)), p, 0xffad42, alpha);
            glow(c, p, 2.15, 0xfff3b8, alpha);
        }
    }
}
fn smoke(c: &mut Canvas, p: Pt, t: f32, z: f32, seed: f32) {
    if !(0.0..1.0).contains(&t) {
        return;
    }
    for i in 0..7 {
        let theta = seed + i as f32 * 2.4;
        let (sn, cs) = theta.sin_cos();
        let drift = z * t;
        let at = (
            p.0 + cs * z * (3. + 13. * t) + drift * 11.,
            p.1 + sn * z * (3. + 8. * t) - drift * (15. + i as f32 * 1.6),
        );
        let color = if i % 2 == 0 { 0x947457 } else { 0xe7ce9b };
        glow(c, at, z * (5. + 18. * t), color, 145. * (1. - t));
    }
}

// Distinct, staggered puffs from the mouth of the cannon and the point of
// impact. The inner flash dies quickly; the smoke hangs in the breeze.
fn blast(c: &mut Canvas, at: Pt, time: f32, seed: f32, z: f32, muzzle: Option<Pt>) {
    let dir = muzzle.unwrap_or((0., -1.));
    let side = (-dir.1, dir.0);
    let (duration, scale) = if muzzle.is_some() {
        (8.7, 0.85 * z)
    } else {
        (10.2, z)
    };
    let age = time / duration;
    if !(0.0..1.0).contains(&age) {
        return;
    }
    for i in 0..6 {
        let theta = seed + i as f32 * 2.4;
        let (sn, cs) = theta.sin_cos();
        let forward = if muzzle.is_some() {
            0.96 + 0.67 * cs
        } else {
            cs + 0.67
        };
        let width = if muzzle.is_some() { 0.53 } else { 0.94 };
        let push = scale * (5. + 24. * age.sqrt());
        let mut p = shift(shift(at, dir, push * forward), side, push * width * sn);
        p.0 += age * 10. * z;
        p.1 -= age * 22. * z;
        let fade = 1. - age;
        let r = scale * (6. + 21. * age);
        glow(c, p, r, 0x504034, 205. * fade);
        glow(
            c,
            (p.0 + r * 0.12, p.1 - r * 0.32),
            r * 0.9,
            0xe0d9bc,
            162. * fade,
        );
        let hot = 1. - age * 2.4;
        if hot > 0. {
            let fire = along(at, p, 0.71);
            glow(c, fire, scale * (6. + hot * 5.), 0xf47920, 245. * hot);
            glow(c, fire, scale * (3. + hot * 3.), 0xffdd5d, 255. * hot);
        }
    }
    let burn = 1. - age * 2.05;
    if burn > 0. {
        glow(c, at, scale * 33., 0xff8525, 181. * burn);
        glow(c, at, scale * 15. * burn, 0xfff4bc, 442. * burn);
    }
}

fn projectile(c: &mut Canvas, shot: &Strike, origin: Pt, end: Pt, time: f32, z: f32, tint: u32) {
    let siege = shot.weapon == Siege;
    let sign = if end.0 < origin.0 { -1. } else { 1. };
    let start = match shot.weapon {
        Tower => (origin.0, origin.1 - 50. * z),
        Keep | Castle => (origin.0 + sign * 15. * z, origin.1 - 70. * z),
        Siege => (
            origin.0 + sign * if shot.catapult { 5. } else { 16. } * z,
            origin.1 - 21. * z,
        ),
        _ => (origin.0 + sign * 7. * z, origin.1 - 15. * z),
    };
    let seed = (shot.shooter % 23) as f32 + shot.tick as f32 * 0.01;
    let distance = (shot.from.0 - shot.to.0).hypot(shot.from.1 - shot.to.1);
    let bolt = shot.variant == Some(Variant::Crossbow);
    let flight = if bolt {
        1.1 + distance * 0.128
    } else if siege {
        2.1 + distance * 0.218
    } else {
        1.4 + distance * 0.235
    };
    let height = z * if bolt {
        3. + distance * 0.75
    } else {
        (if siege && !shot.catapult { 7. } else { 15. }) + distance * 3.2
    };
    let path = |t: f32| {
        let mut pt = along(start, end, t);
        pt.1 -= height * 4. * t * (1. - t);
        pt
    };
    if siege && !shot.catapult && onscreen(start, 80. * z) {
        blast(c, start, time, seed, z, Some(direction(start, path(0.075))));
        if time < 1.8 {
            let b = 1. - time / 1.8;
            let pt = shift(start, direction(start, path(0.075)), z * (11. - 8. * b));
            glow(c, pt, z * 21. * b, 0xff771a, 235. * b);
            flare(c, pt, 9. * b * z, 0xffd588, b);
            streak(c, start, pt, 0xfffbce, 255. * b);
        }
    }
    if shot.player == 1 && shot.weapon == Archer && !bolt && time < 0.85 {
        let at = shift(start, direction(start, path(0.06)), 4. * z);
        flare(c, at, 6. * z, 0xffb75d, 1. - time / 0.85);
    }
    if time < flight {
        let t = time / flight;
        let head = path(t);
        // Rockfall sends its first peanut a little ahead of the boulder.
        // The simulation only records one hit, at the original impact point.
        if siege && shot.player == 4 && t < 0.74 {
            let u = t / 0.74;
            munitions::advance_peanut(c, path(u), u, z);
        }
        if !onscreen(head, 60. * z) {
            return;
        }
        let dir = direction(path(t - 0.02), head);
        let tail = shift(head, dir, (if bolt { -9. } else { -15. }) * z);
        if siege {
            for i in (1..=6).rev() {
                let t = (t - i as f32 * 0.012).max(0.);
                glow(
                    c,
                    path(t),
                    z * (3. + i as f32),
                    if shot.catapult { 0xffddab } else { 0xf5b767 },
                    (7 - i) as f32 * 31.,
                );
            }
            if !munitions::siege(c, shot, head, t, z) {
                let r = (z * 3.6).round().max(2.) as i32;
                c.oval(head.0 as i32, head.1 as i32, r, r, 0x311f17, 255, false);
                glow(c, (head.0 - z, head.1 - z), z * 2., 0xffe7bf, 215.);
            }
        } else if bolt || shot.weapon != Archer || !munitions::bow(c, shot.player, head, dir, t, z)
        {
            streak(c, shift(tail, dir, -10. * z), tail, 0xf5dbac, 115.);
            streak(
                c,
                (tail.0, tail.1 + 1.),
                (head.0, head.1 + 1.),
                0x412813,
                255.,
            );
            streak(c, tail, head, 0xffe6b5, 250.);
            streak(c, tail, shift(tail, dir, 4. * z), tint, 230.);
            glow(c, head, 4.4 * z, GOLD, 172.);
            glow(c, head, 2.6 * z, PAPER, 360.);
        }
    } else if onscreen(end, 100. * z) {
        let age = time - flight;
        if siege {
            let t = (age / 10.).min(1.);
            blast(c, end, age, seed, z, None);
            let f = (1. - 2.4 * t).max(0.);
            if f > 0. {
                let r = (z * (6. + t * 58.)) as i32;
                c.oval(
                    end.0 as i32,
                    end.1 as i32,
                    r,
                    r / 2,
                    0xffce81,
                    (160. * f) as u32,
                    true,
                );
                glow(c, end, z * (19. + 26. * t), 0xeb5a13, 250. * f);
                glow(c, end, z * (9. + 20. * t), 0xffef9c, 380. * f);
            }
            spray(c, end, age / 7., z * 32., seed, true);
        } else {
            let t = (age / 2.1).min(1.);
            if t < 1. {
                flare(c, end, z * 5. * (1. - t), GOLD, 1. - t);
            }
            if shot.lethal {
                smoke(c, end, age / 6., 0.73 * z, seed);
            }
        }
    }
}

fn melee(c: &mut Canvas, shot: &Strike, from: Pt, to: Pt, t: f32, z: f32) {
    let heavy = shot.weapon == Rider;
    let seed = (shot.shooter % 19) as f32;
    let a = (
        from.0,
        from.1
            - z * if heavy || shot.weapon == Scout {
                22.
            } else {
                13.
            },
    );
    if shot.player == 4 && shot.weapon == Spear && shot.variant.is_none() && shot.victim.structure()
    {
        if t < 4.5 {
            munitions::climb(c, a, to, t / 4.5, z);
        }
        return;
    }
    let dir = direction(a, to);
    let perp = (-dir.1, dir.0);
    let reach = (a.0 - to.0)
        .hypot(a.1 - to.1)
        .min(z * if heavy { 35. } else { 28. });
    let tip = shift(a, dir, reach);
    if t < 2.9 {
        let speed = (t / 1.05).min(1.);
        let alpha = (1. - (t - 1.05).max(0.) / 1.85).max(0.) * 255.;
        let p = shift(a, dir, reach * (0.33 + 0.67 * speed));
        if matches!(shot.weapon, Spear | Rider) {
            let back = along(a, p, 0.22);
            streak(c, back, p, 0xffdc93, alpha);
            streak(
                c,
                shift(back, perp, z),
                shift(p, perp, z),
                PAPER,
                alpha * 0.78,
            );
            glow(c, p, z * 4., 0xffecb2, alpha);
            if shot.charged {
                for sign in [-1., 1.] {
                    streak(
                        c,
                        shift(a, perp, z * sign * 5.),
                        shift(p, perp, z * sign * 2.),
                        GOLD,
                        alpha * 0.77,
                    );
                }
            }
        } else {
            // Workers chop and scouts sweep a short, tapered saber arc.
            let arc = |s: f32| {
                let (sn, cs) = (s * 2.3 - 1.25).sin_cos();
                shift(shift(a, dir, cs * reach), perp, sn * reach * 0.77)
            };
            let q = t / 2.9;
            for i in 1..=7 {
                let b = (q - 0.055 * (7 - i) as f32).max(0.);
                streak(
                    c,
                    arc((b - 0.055).max(0.)),
                    arc(b),
                    PAPER,
                    alpha * i as f32 / 7.,
                );
            }
        }
    }
    if t >= 0.9 {
        let f = (1. - (t - 0.9) / 2.).max(0.);
        if f > 0. {
            flare(c, tip, z * if heavy { 8. } else { 5. }, GOLD, f);
        }
        spray(
            c,
            tip,
            (t - 0.9) / 4.5,
            z * if heavy { 20. } else { 13. },
            seed,
            false,
        );
        if shot.lethal || shot.charged {
            smoke(c, tip, (t - 0.9) / 6., z * 0.65, seed);
        }
    }
}

impl App {
    pub(super) fn scaffold(&self, c: &mut Canvas, x: i32, y: i32, level: i32, r: i32) {
        let edge = (r * 3 / 4).max(5);
        let thick = (self.zoom * 2.).round().max(1.) as i32;
        for side in [-1, 1] {
            let px = x + side * edge;
            c.rect(
                (
                    px - thick,
                    level - 3 * thick,
                    thick + 1,
                    y - level + 4 * thick,
                ),
                0x5f412c,
            );
            c.rect(
                (px - thick, level - 3 * thick, 1, y - level + 4 * thick),
                0xc69861,
            );
        }
        for row in (level..y).step_by((18. * self.zoom).max(1.) as usize) {
            let next = (row + (18. * self.zoom) as i32).min(y);
            c.line((x - edge, row), (x, next), 0x684933);
            c.line((x + edge, row), (x, next), 0x684933);
            c.rect((x - edge - 3, row, 2 * edge + 6, thick), 0x80502e);
            c.rect((x - edge - 3, row, 2 * edge + 6, 1), 0xffcc87);
        }
    }
    pub(super) fn fire(&self, c: &mut Canvas, e: &Entity, x: i32, y: i32, height: i32) {
        let z = self.zoom;
        let low = e.hp * 4 < e.max_hp;
        let phase = (self.game.tick % 120) as f32 + self.phase;
        let big = matches!(
            e.kind,
            Keep | Castle
                | Blacksmith
                | University
                | Monument
                | Monastery
                | Workshop
                | Stable
                | Barracks
                | School
                | Market
                | Range
        );
        // Embers and smoke tell the player which structures need repair.
        // Their placement is tied to the building so camera moves are smooth.
        for i in 0..if big && low { 3 } else { 1 } {
            let offset = if big { [-19., 16., 2.][i] } else { 4. };
            let pt = (
                x as f32 + offset * z,
                y as f32 - height as f32 * [0.45, 0.38, 0.59][i] * z,
            );
            let seed = (e.id as usize * 3 + i * 11) as f32;
            let wave = (phase * TAU / 4. + seed).sin();
            for k in 0..4 {
                let life = ((phase + seed + k as f32 * 4.) % 16.) / 16.;
                let drift = pt.0 + z * (life * 14. + (TAU * life + seed).cos() * 2.);
                glow(
                    c,
                    (drift, pt.1 - life * z * 43.),
                    z * (6. + life * 12.),
                    0x3c3029,
                    160. * (1. - life),
                );
            }
            let size = if low { 11. } else { 8. };
            glow(c, pt, z * (size + wave * 2.), 0xfe5517, 222.);
            glow(c, pt, z * (size - 3.), 0xffdc65, 247.);
            for k in 0..3 {
                let life = ((phase + seed + k as f32 * 2.) % 6.) / 6.;
                let ember = (
                    pt.0 + z * (k as f32 * 2. - 2. + wave * 1.5),
                    pt.1 - z * life * size * 1.4,
                );
                glow(c, ember, z * (1. + 5. * (1. - life)), 0xff911e, 195.);
            }
        }
    }
    pub(super) fn battle_pose(&self, e: &Entity) -> (usize, i32, i32) {
        if !troop(e.kind) {
            return (0, 0, 0);
        }
        let age = self.game.tick.saturating_sub(e.hit);
        if e.variant == Some(Variant::Behemoth) {
            let t = (self.game.tick + e.id) as f32 + self.phase;
            let age = age as f32 + self.phase;
            let frame = if e.hit > 0 && age < 7.5 {
                11 + (age * 0.8) as usize
            } else if e.moving {
                3 + (t * 0.8) as usize % 8
            } else {
                [0, 1, 2, 1][(t * 0.3) as usize % 4]
            };
            return (frame, 0, 0);
        }
        if e.hit > 0 && age <= 4 {
            // Repeated gather/build ticks are not a continuous attack.
            if e.working() {
                let cycle = (self.game.tick + e.id) % 10;
                return (
                    match cycle {
                        0 | 1 => 3,
                        2 | 3 => 4,
                        _ => 0,
                    },
                    0,
                    0,
                );
            }
            let f = if age < 2 { 3 } else { 4 };
            let t = (age as f32 + self.phase) / 5.;
            let k = if t < 0.2 { 5. * t } else { 1.25 * (1. - t) };
            let step = match e.kind {
                Siege if e.variant == Some(Variant::Ram) => 6.,
                Siege => -4.,
                Archer => -1.2,
                Rider => 6.,
                Scout => 4.,
                Spear => 3.4,
                Worker => 2.,
                _ => 0.,
            };
            let dx = self.zoom * step * k * if e.flip { -1. } else { 1. };
            return (f, dx.round() as i32, 0);
        }
        if e.moving {
            let stride = (self.game.tick + e.id) % 4;
            let bob = (stride as f32 + self.phase) * PI;
            let dy = if e.kind == Siege {
                0
            } else {
                -(self.zoom * 0.74 * (0.5 - 0.5 * bob.cos())).round() as i32
            };
            (1 + (stride / 2) as usize, 0, dy)
        } else {
            (0, 0, 0)
        }
    }
    pub(super) fn support_fx(&self, c: &mut Canvas, e: &Entity, x: i32, y: i32) {
        let z = self.zoom;
        let t = self.game.tick.saturating_sub(e.hit) as f32 + self.phase;
        let foot = point((x, y));
        if e.variant == Some(Variant::Behemoth) && e.hp * 2 < e.max_hp {
            let clock = (self.game.tick + e.id) as f32 + self.phase;
            let facing = if e.flip { -1. } else { 1. };
            for i in 0..5 {
                let i = i as f32;
                let life = (clock + i * 2.4) % 12. / 12.;
                let dx = -24. + i * 6. + (clock * 0.5 + i).sin() * 3.;
                let p = (
                    foot.0 + z * facing * dx,
                    foot.1 - z * (53. + life * 31. + i * 3.),
                );
                glow(c, p, z * 4., 0xff692b, 195. * (1. - life * life));
                glow(c, p, z * 2., 0xffef90, 245. * (1. - life * life));
            }
        }
        if e.moving && matches!(e.kind, Rider | Scout | Siege | Trader) {
            let time = ((self.game.tick + e.id) % 8) as f32 + self.phase;
            let back = if e.flip { 1. } else { -1. };
            for phase in [0., 4.] {
                let t = ((time + phase) % 8.) / 8.;
                let p = (
                    foot.0 + back * (10. + 11. * t) * z,
                    foot.1 - z * (1. + 4. * t),
                );
                glow(c, p, z * (4. + 9. * t), 0xdec898, 128. * (1. - t));
            }
        }
        if matches!(e.kind, Monk | Trader) && e.hit > 0 && t < 7. {
            let f = 1. - t / 7.;
            for i in -1..=1 {
                let at = (
                    foot.0 + z * 7. * i as f32,
                    foot.1 - z * (19. + t * 2.5 - 4. * (i as f32).abs()),
                );
                flare(c, at, z * 4., 0xffd03f, f);
            }
        }
        if e.carrying {
            let wave = (self.game.tick % 20) as f32 + self.phase;
            flare(
                c,
                (foot.0, foot.1 - 29. * z),
                4. * z,
                GOLD,
                0.72 + 0.27 * (wave * PI / 10.).cos(),
            );
        }
        if e.working() && e.hit != 0 && t < 1. {
            let cycle = (self.game.tick + e.id) % 10;
            if cycle < 3 {
                let point = (foot.0 + z * if e.flip { -8. } else { 8. }, foot.1 - 4. * z);
                spray(
                    c,
                    point,
                    (cycle as f32 + self.phase) / 3.,
                    z * 6.,
                    e.id as f32,
                    false,
                );
            }
        }
    }
    pub(super) fn battle_fx(&self, c: &mut Canvas) {
        let z = self.zoom;
        // Limit overdraw during dense clashes. Both endpoints must be in
        // sight. Neither trails nor particle bursts reveal hidden attackers.
        let mut shown = 0;
        for fx in self.game.strikes.iter().rev() {
            if self.seen[tile(fx.from.0, fx.from.1)] != 2 || self.seen[tile(fx.to.0, fx.to.1)] != 2
            {
                continue;
            }
            let time = (self.game.tick - fx.tick) as f32 + self.phase;
            let from = point(self.project(fx.from.0, fx.from.1));
            let mut to = point(self.project(fx.to.0, fx.to.1));
            if fx.variant == Some(Variant::Behemoth) {
                // Follow a moving jaw only while the shooter remains visible.
                // The impact stays at the original point of damage.
                let from = self
                    .game
                    .entities
                    .get(fx.shooter as usize)
                    .filter(|e| e.hit == fx.tick && self.visible(e))
                    .map_or(from, |e| {
                        let (x, y) = self.world_position(e);
                        point(self.project(x, y))
                    });
                if onscreen(to, 350. * z) || onscreen(from, 350. * z) {
                    faultfire::draw(c, fx, from, to, time, z);
                }
                continue;
            }
            to.1 -= z * match fx.victim {
                Rider | Scout => 19.,
                Keep => 61.,
                Tower => 32.,
                k if troop(k) => 11.,
                _ => 23.,
            };
            if fx.variant == Some(Variant::Ram) {
                // A ram hits at the end of its shaft. Dust and chips fall at
                // the point of contact, with no ballistic travel or muzzle flash.
                let tip = shift((from.0, from.1 - 12. * z), direction(from, to), 24. * z);
                let seed = (fx.shooter % 23) as f32;
                smoke(c, tip, (time - 0.6) / 6., 0.9 * z, seed);
                spray(c, tip, (time - 0.6) / 5., 16. * z, seed, true);
                continue;
            }
            if fx.victim == Keep && fx.weapon == Siege {
                // Vary the mortar strikes across the façade, never the sim hit.
                let seed = (fx.shooter % 27) as f32 * 2.4 + fx.tick as f32 * 0.2;
                to.0 += z * seed.sin() * 26.;
                to.1 += z * seed.cos() * 16.;
            }
            let ranged = matches!(fx.weapon, Archer | Siege | Keep | Tower | Castle);
            if time
                > if fx.weapon == Siege {
                    15.
                } else if fx.lethal || fx.charged {
                    10.
                } else {
                    6.
                }
            {
                continue;
            }
            let pad = if ranged { 260. * z } else { 60. * z };
            if !onscreen(to, pad) && !onscreen(from, pad) {
                continue;
            }
            if shown >= 360 {
                break;
            }
            shown += 1;
            if ranged {
                projectile(c, fx, from, to, time, z, c.player_color(fx.player));
            } else {
                melee(c, fx, from, to, time, z);
            }
        }
        for (owner, cast) in self.game.casts.iter().enumerate() {
            let Some(fx) = cast else { continue };
            if self.seen[tile(fx.at.0, fx.at.1)] != 2 {
                continue;
            }
            let t = ((self.game.tick - fx.tick) as f32 + self.phase) / 15.;
            let center = self.project(fx.at.0, fx.at.1);
            let tint = c.player_color(owner);
            let (radius, fade) = (fx.radius * 46.67 * z, (1. - t).powi(2));
            for i in 0..2 {
                let q = (t * 1.8 - 0.17 * i as f32).clamp(0., 1.);
                if q > 0. && q < 1. {
                    let reach = if owner == 1 {
                        (1. - q).powi(2)
                    } else {
                        1. - (1. - q).powi(3)
                    };
                    let r = (reach * radius) as i32;
                    c.oval(
                        center.0,
                        center.1,
                        r,
                        r / 2,
                        if i == 0 { tint } else { PAPER },
                        (187. * fade) as u32,
                        true,
                    );
                }
            }
            if owner == 4 && t < 0.26 {
                glow(
                    c,
                    point(center),
                    radius * 0.75,
                    PAPER,
                    (1. - t / 0.26) * 158.,
                );
            }
            munitions::cast(c, owner, point(center), radius, t, z);
            // Distinct particles for each clan, distributed on the same
            // isometric circle as the real power area.
            for i in 0..28 {
                let a = TAU * i as f32 / 28.;
                let d = (a.cos(), a.sin() * 0.515);
                let u = (i * 17 % 23) as f32 / 23.;
                let r = radius * (0.33 + 0.62 * u);
                let at = shift(point(center), d, r);
                match owner {
                    0 => glow(
                        c,
                        shift(point(center), d, r * t.sqrt()),
                        z * 12.,
                        tint,
                        135. * fade,
                    ),
                    1 => streak(
                        c,
                        shift(point(center), d, r * fade),
                        shift(point(center), d, r * (fade + 0.12)),
                        tint,
                        195. * fade,
                    ),
                    2 => spray(c, at, t, z * 28., a, true),
                    3 => glow(
                        c,
                        (at.0, at.1 + 8. * z * (a * 4. + TAU * t).sin()),
                        z * 8.,
                        tint,
                        220. * fade,
                    ),
                    4 => flare(c, at, z * 8., tint, fade),
                    _ => {
                        let p = (at.0, at.1 - z * 47. * t);
                        let len = z * 4. * (1. - t);
                        for axis in [(1., 0.), (0., 1.)] {
                            streak(
                                c,
                                shift(p, axis, -len),
                                shift(p, axis, len),
                                0xaff7bd,
                                245. * fade,
                            )
                        }
                    }
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample(weapon: Kind, player: usize) -> Strike {
        Strike {
            tick: 8,
            shooter: 12,
            player,
            weapon,
            variant: None,
            victim: Spear,
            from: (38., 42.),
            to: (42., 38.),
            charged: false,
            lethal: false,
            catapult: false,
        }
    }

    #[test]
    fn clan_rounds_are_distinct_even_when_clans_wear_the_same_color() {
        let mut c = Canvas::new();
        let mut render = |shot: Strike| {
            c.pixels.fill(INK);
            projectile(&mut c, &shot, (20., 135.), (260., 119.), 1.25, 1., GOLD);
            c.pixels
                .chunks_exact(W as usize)
                .take(140)
                .flat_map(|row| &row[0..280])
                .copied()
                .collect::<Vec<_>>()
        };
        for (kind, players) in [(Archer, [0, 1, 2, 3, 4]), (Siege, [0, 1, 2, 4, 5])] {
            let mut frames = std::collections::HashSet::new();
            for p in players {
                let frame = render(sample(kind, p));
                assert!(frame.iter().any(|&pixel| pixel != INK));
                assert!(
                    frames.insert(frame),
                    "shared signature for {kind:?} clan {p}"
                );
            }
        }
        let mut old = sample(Siege, 0);
        old.catapult = true;
        assert_ne!(
            render(old),
            render(sample(Siege, 0)),
            "Bagel Bombard needs Age III"
        );
        let mut bolt = sample(Archer, 4);
        bolt.variant = Some(Variant::Crossbow);
        assert_eq!(render(bolt), render(Strike { player: 1, ..bolt }));
        assert_eq!(render(sample(Tower, 3)), render(sample(Tower, 4)));
    }

    #[test]
    fn climbing_line_only_reaches_buildings_and_retracts() {
        let mut c = Canvas::new();
        let mut reaches_wall = |shot: Strike, t: f32| {
            c.pixels.fill(INK);
            melee(&mut c, &shot, (40., 130.), (120., 68.), t, 1.);
            c.pixels
                .chunks_exact(W as usize)
                .skip(61)
                .take(14)
                .any(|row| row[113..127].iter().any(|&px| px != INK))
        };
        let ordinary = sample(Spear, 4);
        let climbing = Strike {
            victim: Wall,
            ..ordinary
        };
        assert!(!reaches_wall(ordinary, 2.5));
        assert!(!reaches_wall(
            Strike {
                player: 2,
                ..climbing
            },
            2.5
        ));
        assert!(reaches_wall(climbing, 2.5));
        assert!(!reaches_wall(climbing, 4.3));
    }

    #[test]
    fn cast_motifs_animate_and_clip_at_zoom_limits() {
        let mut c = Canvas::new();
        for s in [0.62, 2.] {
            for p in 0..6 {
                for at in [(-1., -1.), (W as f32, H as f32)] {
                    munitions::cast(&mut c, p, at, 150. * s, 0.32, s);
                }
                c.pixels.fill(INK);
                munitions::cast(&mut c, p, (360., 200.), 150. * s, 0.32, s);
                assert!(c.pixels.iter().any(|&px| px != INK));
                let initial = c.pixels.clone();
                c.pixels.fill(INK);
                munitions::cast(&mut c, p, (360., 200.), 150. * s, 0.55, s);
                assert!(initial != c.pixels);
            }
        }
    }

    #[test]
    fn projectiles_follow_subticks_and_do_not_reveal_hidden_combat() {
        let mut app = App::new();
        app.cam = (40., 40.);
        app.game.tick = 9;
        let mut c = Canvas::new();
        app.game.strikes.push_back(sample(Archer, 0));
        app.seen[tile(42., 38.)] = 2;
        app.battle_fx(&mut c);
        assert!(c.pixels.iter().all(|&p| p == INK));
        app.seen[tile(38., 42.)] = 2;
        app.battle_fx(&mut c);
        assert!(c.pixels.iter().any(|&p| p != INK));
        let release = c.pixels.clone();
        c.pixels.fill(INK);
        app.battle_fx(&mut c);
        assert!(release == c.pixels);
        app.phase = 0.75;
        c.pixels.fill(INK);
        app.battle_fx(&mut c);
        assert!(release != c.pixels);
        app.seen[tile(42., 38.)] = 1;
        c.pixels.fill(INK);
        app.battle_fx(&mut c);
        assert!(c.pixels.iter().all(|&p| p == INK));
    }

    #[test]
    fn quakehorn_pose_and_jet_share_the_open_jaw_and_obey_fog() {
        let mut app = App::new();
        let mut c = Canvas::new();
        app.cam = (40., 40.);
        app.zoom = 1.;
        let id = app.game.spawn(5, Siege, 38., 42.);
        let shot = Strike {
            variant: Some(Variant::Behemoth),
            ..sample(Siege, 5)
        };
        app.game.entities[id].variant = shot.variant;
        app.game.entities[id].hit = shot.tick;
        app.game.strikes.push_back(shot);
        app.seen[tile(38., 42.)] = 2;
        app.game.tick = shot.tick + 3;
        app.phase = 0.5;
        assert_eq!(app.battle_pose(&app.game.entities[id]), (13, 0, 0));
        app.battle_fx(&mut c);
        assert!(c.pixels.iter().all(|&p| p == INK));
        app.seen[tile(42., 38.)] = 2;
        app.battle_fx(&mut c);
        let jaw = app.project(38., 42.);
        assert_ne!(c.pixels[((jaw.1 - 52) * W + jaw.0 + 51) as usize], INK);
        let mid_jet = c.pixels.clone();
        c.pixels.fill(INK);
        app.battle_fx(&mut c);
        assert!(mid_jet == c.pixels);
        app.game.tick += 1;
        assert_eq!(app.battle_pose(&app.game.entities[id]), (14, 0, 0));
        c.pixels.fill(INK);
        app.battle_fx(&mut c);
        let target = app.project(42., 38.);
        assert_ne!(c.pixels[((target.1 - 12) * W + target.0) as usize], INK);
        app.game.tick += 4;
        app.game.entities[id].moving = true;
        assert!((3..=10).contains(&app.battle_pose(&app.game.entities[id]).0));
    }

    #[test]
    fn pose_recovers_after_strike_and_handles_reverse_facing() {
        let mut app = App::new();
        let id = app.game.spawn(0, Rider, 40., 40.);
        app.game.entities[id].hit = 1;
        app.game.tick = 2;
        let (pose, x, _) = app.battle_pose(&app.game.entities[id]);
        assert_eq!(pose, 3);
        assert!(x > 0);
        app.game.entities[id].flip = true;
        assert_eq!(app.battle_pose(&app.game.entities[id]).1, -x);
        app.game.tick = 3;
        assert_eq!(app.battle_pose(&app.game.entities[id]).0, 4);
        app.game.tick = 6;
        assert_eq!(app.battle_pose(&app.game.entities[id]), (0, 0, 0));
    }
}
