// The living siege engine fires at a point recorded by the simulation. The
// effect never asks for a live target, even if the victim rides away or dies.
use super::*;

const FLIGHT: f32 = 4.;
const DURATION: f32 = 15.;
const RADIUS: f32 = 2.1;

fn jet(c: &mut Canvas, start: Pt, end: Pt, age: f32, z: f32, seed: f32) {
    let front = ((age - 2.5) / (FLIGHT - 2.5)).clamp(0., 1.);
    let rear = ((age - 5.) / 0.8).clamp(0., 1.);
    let dir = direction(start, end);
    let side = (-dir.1, dir.0);
    let a = along(start, end, rear);
    let b = along(start, end, front);
    // Keep the white-hot core continuous. Flickering particles only affect
    // the cooler outer layers of the jet.
    // Sample distance to the segment per pixel. Parallel one-pixel strokes
    // otherwise leave gaps at oblique firing angles.
    let pad = 11. * z;
    let length = (b.0 - a.0).hypot(b.1 - a.1);
    let left = ((a.0.min(b.0) - pad) as i32).max(0);
    let right = ((a.0.max(b.0) + pad) as i32).min(W - 1);
    let top = ((a.1.min(b.1) - pad) as i32).max(0);
    let bottom = ((a.1.max(b.1) + pad) as i32).min(H - 1);
    for y in top..=bottom {
        let dy = y as f32 - a.1;
        for x in left..=right {
            let dx = x as f32 - a.0;
            let span = dx * dir.0 + dy * dir.1;
            let across = dx * side.0 + dy * side.1;
            if across.abs() >= pad || span < -pad || span > length + pad {
                continue;
            }
            let over = span - span.clamp(0., length);
            let r = (across * across + over * over).sqrt() / z;
            if r >= 11. {
                continue;
            }
            let (col, alpha) = if r < 2. {
                (blend(0xfffbdc, 0xffcc49, ((r - 1.) * 255.) as u32), 255)
            } else {
                (
                    blend(0xffcc49, 0xff5014, ((r - 2.) * 88.) as u32),
                    ((11. - r) * 29.) as u32,
                )
            };
            let p = &mut c.pixels[(y * W + x) as usize];
            *p = blend(*p, col, alpha);
        }
    }
    for i in 0..22 {
        let t = (age * 0.42 + i as f32 * 0.618).fract();
        if t < rear || t > front {
            continue;
        }
        let phase = seed + i as f32 * 2.4;
        let offset = phase.sin() * (3. + t * 8.) * z;
        let p = shift(along(start, end, t), side, offset);
        let r = z * (5. + t * 4. + 2. * phase.cos());
        glow(c, p, r, 0xffbc32, 172.);
        streak(c, shift(p, dir, -9. * z), p, 0xffefad, 240.);
    }
    glow(c, b, 19. * z, 0xffbd32, 220.);
    glow(c, b, 7. * z, 0xfffbdc, 238.);
}

fn rupture(c: &mut Canvas, ground: Pt, hit: Pt, k: f32, z: f32, seed: f32) {
    let fade = (2.6 * (1. - k)).min(1.);
    let wave = z * RADIUS * 46.66 * (1. - (1. - k * 1.6).max(0.).powi(3));
    let ring = (1.4 - k * 1.95).clamp(0., 1.);
    c.oval(
        ground.0 as i32,
        ground.1 as i32,
        wave as i32,
        (wave * 0.515) as i32,
        0xffdf85,
        (237. * ring) as u32,
        true,
    );
    for i in 0..10 {
        let i = i as f32;
        let a = seed + i * 2.4;
        let r = wave * (0.65 + 0.21 * (i * 3.7).sin());
        let mut prev = ground;
        for j in 1..=4 {
            let j = j as f32;
            let angle = a + 0.15 * (i * 7. + j * 17.).sin();
            let p = shift(ground, (angle.cos(), angle.sin() * 0.515), r * j / 4.);
            let side = (-angle.sin(), angle.cos());
            for d in [-z, z] {
                streak(
                    c,
                    shift(prev, side, d),
                    shift(p, side, d),
                    0x442215,
                    180. * fade,
                );
            }
            streak(
                c,
                prev,
                p,
                if k < 0.3 { 0xffea75 } else { 0xff8122 },
                255. * fade,
            );
            prev = p;
        }
    }
    spray(c, hit, k * 1.28, 64. * z, seed, true);
    spray(c, ground, k * 1.15, 52. * z, seed + 2., true);
    for i in 0..16 {
        let t = (k - i as f32 * 0.014) * 1.34;
        if !(0.0..1.0).contains(&t) {
            continue;
        }
        let angle = seed + i as f32 * 2.4;
        let r = z * (10. + 13. * t);
        let mut at = along(hit, ground, t);
        at.0 += angle.cos() * z * (9. + 26. * t);
        at.1 -= t * z * (45. + 29. * angle.sin());
        glow(c, at, r * 1.25, 0x463b32, 150. * (1. - t));
        if t < 0.6 {
            glow(c, at, r, 0xff6511, 230. * (1. - t * 1.65));
            glow(c, at, r * 0.64, 0xffdb54, 218. * (1. - t * 1.65));
        }
    }
    if k < 0.33 {
        flare(c, hit, 24. * z, 0xffce66, 1. - k * 3.);
    }
}

pub(super) fn draw(c: &mut Canvas, fx: &Strike, from: Pt, to: Pt, age: f32, z: f32) {
    if !(0.0..DURATION).contains(&age) {
        return;
    }
    let seed = fx.shooter as f32 * 0.33 + fx.tick as f32 * 0.91;
    let facing = if fx.to.1 - fx.from.1 > fx.to.0 - fx.from.0 {
        -1.
    } else {
        1.
    };
    let height = match fx.victim {
        Rider | Scout => 19.,
        Keep => 45.,
        Tower => 27.,
        k if troop(k) => 12.,
        _ => 23.,
    };
    let hit = (to.0, to.1 - z * height);
    if age < 5.8 {
        // Match the atlas jaw rig on the two charging and two firing poses.
        let (x, y) = if age < 1.25 {
            (45., 56.)
        } else if age < 2.5 {
            (45., 57.)
        } else {
            (51., 52.)
        };
        let jaw = (from.0 + facing * x * z, from.1 - y * z);
        let heat = if age < 2.5 {
            0.23 + 0.77 * age / 2.5
        } else {
            (5.2 - age).clamp(0., 1.)
        };
        glow(c, jaw, 22. * heat * z, 0xff9c29, 211. * heat);
        flare(c, jaw, 9. * heat * z, 0xffdc79, heat);
        if age >= 2.5 {
            jet(c, jaw, hit, age, z, seed);
        }
    }
    if age >= FLIGHT {
        rupture(c, to, hit, (age - FLIGHT) / (DURATION - FLIGHT), z, seed);
    }
}
