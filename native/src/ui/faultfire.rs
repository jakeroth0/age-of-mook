// The living siege engine fires at a point recorded by the simulation. The
// effect never asks for a live target, even if the victim rides away or dies.
use super::*;

const FLIGHT: f32 = 4.;
const DURATION: f32 = 15.;
const RADIUS: f32 = 2.1;
// Atlas mouth anchors for exposures 11–15, shared with quake-art.js.
pub(super) const JAWS: [Pt; 5] = [
    (43., -71.),
    (36., -69.),
    (53., -56.),
    (53., -56.),
    (51., -52.),
];

// A repeatable noise volume in the moving frame of the flame. Use the
// same lattice and thermal ramp as public/game/combatfx.js. No simulation RNG.
static FIELD: [f32; 4096] = {
    let mut table = [0.; 4096];
    let mut seed = 37u32;
    let mut i = 0;
    while i < 4096 {
        seed = seed.wrapping_mul(1664525).wrapping_add(1013904223);
        table[i] = (seed >> 16) as f32 / 32768. - 1.;
        i += 1;
    }
    table
};
const COALS: [(u32, f32); 10] = [
    (0x68452c, 0.),
    (0x9c502f, 42.),
    (0xca4716, 99.),
    (0xbe4010, 188.),
    (0xf2660e, 229.),
    (0xff9c17, 243.),
    (0xffca4a, 251.),
    (0xffe280, 254.),
    (0xfff3b6, 255.),
    (0xfffae3, 255.),
];
#[inline]
fn eddy(u: f32, v: f32) -> f32 {
    let (x, y) = (u.floor(), v.floor());
    let (dx, dy) = (u - x, v - y);
    let (fx, fy) = (dx * dx * (3. - 2. * dx), dy * dy * (3. - 2. * dy));
    let (l, r) = ((x as i32 & 63) as usize, ((x as i32 + 1) & 63) as usize);
    let (a, b) = (
        (y as i32 & 63) as usize * 64,
        ((y as i32 + 1) & 63) as usize * 64,
    );
    (1. - fy) * ((1. - fx) * FIELD[a + l] + fx * FIELD[a + r])
        + fy * ((1. - fx) * FIELD[b + l] + fx * FIELD[b + r])
}

// Local distance along the plume, distance from its centre, thermal
// turbulence and tip cooling determine opacity and colour per pixel.
fn breath(c: &mut Canvas, start: Pt, hit: Pt, age: f32, z: f32, seed: f32) {
    let dir = direction(start, hit);
    let side = (-dir.1, dir.0);
    let length = (start.0 - hit.0).hypot(start.1 - hit.1) / z;
    if length < 1. {
        return;
    }
    let front = ((age - 2.5) / 1.5).clamp(0., 1.);
    let rear = ((age - 5.) / 0.8).clamp(0., 1.);
    let (a, b) = (length * rear, length * front);
    let spread = (0.43 + length / 140.).min(1.);
    let phase = seed % 61.;
    let flow = age * (14. + length.min(200.) * 0.06);
    let p = along(start, hit, rear);
    let q = along(start, hit, front);
    let pad = (14. + 31. * front) * z;
    let left = ((p.0.min(q.0) - pad) as i32).max(0);
    let right = ((p.0.max(q.0) + pad) as i32).min(W - 1);
    let top = ((p.1.min(q.1) - pad) as i32).max(0);
    let bottom = ((p.1.max(q.1) + pad) as i32).min(H - 1);
    for y in top..=bottom {
        let dy = (y as f32 - start.1) / z;
        for x in left..=right {
            let dx = (x as f32 - start.0) / z;
            let u = dx * dir.0 + dy * dir.1;
            let v = dx * side.0 + dy * side.1;
            let t = (u / length).clamp(0., 1.);
            let radius = 3.2 + 16. * t * spread;
            let end = (a - u).max(u - b).max(0.) / radius;
            let arc = -dir.0 * 19. * t * (1. - t);
            if end > 1.6 || (v - arc).abs() > 2.2 * radius {
                continue;
            }
            let center = arc + 0.23 * radius * eddy((u - flow) * 0.047, phase);
            let transverse = (v - center) / radius;
            if transverse.abs() > 1.95 {
                continue;
            }
            let edge = transverse.abs() * 0.29;
            let stream = u - flow * (1. - 0.15 * (transverse * transverse).min(1.));
            let billow = eddy(stream * 0.056, v * 0.105 + phase);
            let detail = eddy((u - flow) * 0.175 + phase, v * 0.24);
            let fine = eddy((u - 1.2 * flow) * 0.26, v * 0.53 + phase);
            let flicker = 0.26 * eddy((u - flow) * 0.068, phase + 9.);
            let heat = 1.02 - 0.37 * t - (transverse * transverse + 0.88 * end * end) * 0.71
                + (0.27 + t * 0.65 + edge) * (billow * 0.56 + detail * 0.42 + fine * 0.3 + flicker);
            if heat <= 0. {
                continue;
            }
            let idx = heat.min(1.) * 9.;
            let (dark, lo) = COALS[idx as usize];
            let (bright, hi) = COALS[idx.ceil() as usize];
            let rgb = blend(dark, bright, (idx.fract() * 255.) as u32);
            let opacity = lo + (hi - lo) * idx.fract();
            let dst = &mut c.pixels[(y * W + x) as usize];
            *dst = blend(*dst, rgb, opacity as u32);
        }
    }
    for i in 0..27 {
        let t = (age * 0.39 + i as f32 * 0.618).fract();
        if t < rear || t > front {
            continue;
        }
        let angle = seed + i as f32 * 2.4;
        let v = angle.sin() * (3. + 23. * t * spread) - dir.0 * 19. * t * (1. - t);
        let u = t * length;
        let p = shift(shift(start, dir, u * z), side, v * z);
        let q = shift(
            shift(start, dir, (u - 3. - 3. * (angle * 7.).cos()).max(a) * z),
            side,
            v * 0.94 * z,
        );
        streak(c, p, q, if i % 3 == 0 { 0xff8934 } else { 0xffe397 }, 208.);
    }
}

fn impact(c: &mut Canvas, ground: Pt, hit: Pt, k: f32, z: f32, seed: f32) {
    let span = RADIUS * 46.66 * z;
    // The ground throws up dust and grit, followed by hot ash. The smoke
    // rises clear of nearby units while the soil settles in projection.
    for i in 0..13 {
        let a = seed + i as f32 * 2.4;
        let d = span * 0.76 * (0.45 + 0.4 * (i as f32 * 7. + seed).cos()) * (1. - (1. - k).powi(3));
        let mut p = shift(ground, (a.cos(), 0.5 * a.sin()), d);
        p.1 -= 6. * k * z;
        let r = z * (10. + 17. * k);
        glow(c, p, r, 0xa77e51, 96. * (1. - k));
    }
    spray(c, ground, k * 1.57, 48. * z, seed + 2., true);
    for i in 0..25 {
        let t = (k - i as f32 * 0.007) * 1.22;
        if !(0.0..1.0).contains(&t) {
            continue;
        }
        let a = seed + i as f32 * 2.4;
        let r = (5. + t * 18.) * (1. + 0.31 * (a * 5.).cos()) * z;
        let mut p = along(hit, ground, t);
        p.0 += (a.cos() * (4. + 32. * t) + 10. * t) * z;
        p.1 -= (38. + 22. * a.sin()) * t * z;
        glow(c, p, r * 1.16, 0x413832, 112. * (1. - t));
        let high = (p.0, p.1 - r * 0.32);
        glow(c, high, r * 0.86, 0xd6a171, 37. * (1. - t));
        if t < 0.38 {
            let hot = 1. - t / 0.38;
            glow(c, p, r, 0xf26b12, 170. * hot);
            glow(c, high, r * 0.68, 0xffcc62, 199. * hot);
        }
    }
    for i in 0..18 {
        let t = (k - (i % 6) as f32 * 0.034) * 1.46;
        if !(0.0..1.0).contains(&t) {
            continue;
        }
        let a = seed + i as f32 * 2.4;
        let d = span * (0.53 + 0.25 * (a * 3.7).cos()) * t * (2. - t);
        let mut p = shift(ground, (a.cos(), a.sin() * 0.515), d);
        p.0 += 4. * t * z;
        p.1 -= 4. * t * (1. - t) * (14. + 11. * (a * 7.).sin()) * z;
        let q = shift(p, (-2. * a.cos(), 3.), (1. - t) * z);
        glow(c, p, 6. * (1. - t) * z, 0xff8827, 160. * (1. - t));
        streak(
            c,
            q,
            p,
            if i % 2 == 0 { 0xffe493 } else { 0xffb048 },
            205. * (1. - t),
        );
    }
    let heat = (1. - k * 3.75).max(0.);
    glow(c, hit, 29. * z, 0xff8c24, 163. * heat);
    glow(c, hit, 12. * z, 0xffefac, 214. * heat);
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
        let (x, y) = JAWS[(age * 0.8) as usize];
        let jaw = (from.0 + facing * x * z, from.1 + y * z);
        let heat = if age < 2.5 {
            0.23 + 0.77 * age / 2.5
        } else {
            (5.5 - age).clamp(0., 1.)
        };
        glow(c, jaw, 16. * heat * z, 0xff9c29, 164. * heat);
        glow(c, jaw, 6. * heat * z, 0xffe9a1, 240. * heat);
        if age >= 2.5 {
            breath(c, jaw, hit, age, z, seed);
        }
    }
    if age >= FLIGHT {
        impact(c, to, hit, (age - FLIGHT) / (DURATION - FLIGHT), z, seed);
    }
}
