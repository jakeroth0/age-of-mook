// The geometry encodes clan identity. Only the enamel follows the player's dye.
use crate::draw::{blend, Canvas, H, INK, PAPER, W};

pub(super) const TRAIT: [&str; 7] = [
    "Bagel Ovens",
    "Fishing Script",
    "Snack Thief",
    "Plain Chips",
    "Peanut Ammo",
    "Civil Engineering",
    "Range Cards",
];

pub(super) const FLAVOR: [&str; 7] = [
    "Bagels, code and Star Trek",
    "Writes code. Casts lines.",
    "Bears fan and snack thief",
    "Plain chips and midnight piano",
    "Trail photos and spell decks",
    "Tony runs the job site",
    "ROTC at dawn. Golf by noon.",
];

// Draw in a 64-unit square so the same charges read on cards and in the HUD.
fn charge(p: usize, x: f32, y: f32) -> Option<u32> {
    const GILT: u32 = 0xf9c564;
    let a = x.abs();
    let oval = |u: f32, v: f32, w: f32, h: f32| ((x - u) / w).powi(2) + ((y - v) / h).powi(2) <= 1.;
    let disc = |u, v, r| oval(u, v, r, r);
    match p {
        0 => {
            // Sesame ring and six circuit traces.
            if disc(0., 0., 13.5) && !disc(0., 0., 5.5) {
                if oval(-7., -6., 1.25, 2.)
                    || oval(2., -9., 2., 1.25)
                    || oval(9., 1., 1.25, 2.)
                    || oval(-3., 8., 2., 1.25)
                {
                    return Some(0x99602f);
                }
                return Some(if y < -4. { PAPER } else { GILT });
            }
            if (a > 11. && a < 19. && y.abs() < 1.5)
                || (a - 8.).abs() < 1.35 && (9.0..16.0).contains(&y.abs())
                || disc(18. * x.signum(), 0., 2.)
                || disc(8. * x.signum(), 15. * y.signum(), 2.3)
            {
                return Some(0x8de8db);
            }
        }
        1 => {
            // A silver fish crossing a golden barbed hook.
            if oval(-3., -4., 12.5, 6.5)
                || (6.0..17.0).contains(&x) && (y + 4.).abs() < 0.68 * (x - 5.)
            {
                return Some(if disc(-10., -5., 1.65) {
                    INK
                } else if y > -3. {
                    0x98dfec
                } else {
                    PAPER
                });
            }
            if (y >= 6. && disc(-1., 6., 11.) && !disc(-1., 6., 7.5))
                || (6.5..10.).contains(&x) && (-16.0..6.0).contains(&y)
                || (-12.0..-3.0).contains(&x) && (x + 12.) * 0.95 < y + 0.5 && y < 8.
                || disc(8.25, -15., 3.)
            {
                return Some(GILT);
            }
        }
        2 => {
            // The four toe pads tilt out from the paw.
            if oval(6. * x.signum(), -10., 4., 6.) || oval(15. * x.signum(), -4., 3.7, 5.1) {
                return Some(PAPER);
            }
            if oval(0., 6., 8., 8.) || oval(6. * x.signum(), 10., 6., 5.5) {
                return Some(if y < 7. { PAPER } else { GILT });
            }
        }
        3 => {
            // Piano keys beneath a paired eighth note.
            if a <= 16. && (4.0..14.0).contains(&y) {
                let key = (x + 16.) % 8.;
                if key < 1.15 || (y < 10. && a > 0.5 && a < 10. && (a - 8.).abs() < 2.) {
                    return None;
                }
                return Some(PAPER);
            }
            if oval(-8., -2., 4.6, 3.4)
                || oval(5., -5., 4.6, 3.4)
                || (-6.5..9.5).contains(&x)
                    && y > -15. - 0.21 * x
                    && (y < -10.5 - 0.21 * x || a > 6. && y < -4.5 || x < -3. && y < -1.5)
            {
                return Some(GILT);
            }
        }
        4 => {
            // A trail camera with the mountain reflected in its lens.
            if disc(0., 1., 9.5) {
                return (y > -4. + a * 1.28 && y < 6.).then_some(GILT);
            }
            if disc(0., 1., 11.5) {
                return Some(GILT);
            }
            if (a < 18. && (-9.5..12.).contains(&y) && a + (y - 1.).abs() < 26.)
                || a < 7. && (-14.5..-9.).contains(&y)
            {
                return Some(if disc(-14., -5.5, 1.7) { INK } else { PAPER });
            }
        }
        6 => {
            // Crossed gold irons with a white ball above the grips.
            if disc(0., -10., 5.5) {
                return Some(if y > -8.5 { 0xbed3e8 } else { PAPER });
            }
            if (a - (y - 2.).abs() * 0.78).abs() < 2. && (-14.0..15.).contains(&y)
                || oval(13. * x.signum(), 13., 6., 3.5)
            {
                return Some(if y < -7. { PAPER } else { GILT });
            }
        }
        _ => {
            // Match the little gold terrier embroidered on Josh's cloak.
            let head = oval(-10., -7.5, 6.8, 6.7)
                || (-19.0..-12.0).contains(&x) && (-8.5..-3.0).contains(&y)
                || (-13.0..-5.0).contains(&x) && y < -10. && y > -17. + (x + 7.).abs() * 1.4;
            let body =
                oval(1., 1.5, 12., 6.5) || (-10.0..-3.0).contains(&x) && (-6.0..4.0).contains(&y);
            let paws = (6.0..10.0).contains(&a) && (1.0..13.0).contains(&y)
                || (11.0..13.0).contains(&y)
                    && ((-12.0..-8.0).contains(&x) || (4.0..8.0).contains(&x));
            let tail = (10.0..18.0).contains(&x) && (x * 1.6 + y - 18.).abs() < 2.5;
            if head || body || paws || tail {
                return Some(if disc(-12.5, -9.5, 1.4) {
                    INK
                } else if y < -3. || (-4.0..-1.0).contains(&y) && x < -4. {
                    PAPER
                } else {
                    GILT
                });
            }
        }
    }
    None
}

fn enamel(p: usize, x: f32, y: f32, color: u32) -> Option<u32> {
    let a = x.abs();
    let rim = (26. - a - y * 0.07)
        .min(y + 32. - a * 0.19)
        .min(32. - y - a * (0.52 + a * 0.026));
    if rim < 0. {
        return None;
    }
    if rim < 1.2 {
        return Some(INK);
    }
    if rim < 3.5 {
        return Some(blend(
            0xffedb5,
            0xae753a,
            ((y + 32.) * 3.2 + x * 1.9).clamp(0., 255.) as u32,
        ));
    }
    if rim < 6.8 {
        return Some(color);
    }
    if let Some(mark) = charge(p, x, y + 2.) {
        return Some(mark);
    }
    let intensity = if x < 0. { 92. } else { 61. };
    Some(blend(0x0a1320, color, (intensity - y * 1.2) as u32))
}

pub(super) fn crest(c: &mut Canvas, p: usize, x: i32, y: i32, size: i32, color: u32) {
    if size <= 0 {
        return;
    }
    let (left, top) = (x - size / 2, y - size / 2);
    let k = 64. / size as f32;
    for row in top.max(0)..(top + size).min(H) {
        for col in left.max(0)..(left + size).min(W) {
            let dst = &mut c.pixels[(row * W + col) as usize];
            // Quarter-pixel samples preserve fine inlays at small sizes.
            let mut sum = [0; 3];
            for sy in [0.25, 0.75] {
                for sx in [0.25, 0.75] {
                    let u = ((col - left) as f32 + sx) * k - 32.;
                    let v = ((row - top) as f32 + sy) * k - 32.;
                    let rgb = enamel(p, u, v, color).unwrap_or(*dst);
                    sum[0] += rgb >> 16;
                    sum[1] += (rgb >> 8) & 255;
                    sum[2] += rgb & 255;
                }
            }
            *dst = ((sum[0] / 4) << 16) | ((sum[1] / 4) << 8) | (sum[2] / 4);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn each_clan_reads_at_hud_size_even_in_the_same_color() {
        let mut c = Canvas::new();
        let mut shields = std::collections::HashSet::new();
        for (p, line) in FLAVOR.iter().enumerate() {
            assert!(line.is_ascii() && Canvas::width(line, 12, 0) <= 178);
            c.pixels.fill(INK);
            crest(&mut c, p, 12, 12, 24, 0x183b78);
            let glyph: Vec<_> = c
                .pixels
                .chunks_exact(W as usize)
                .take(24)
                .flat_map(|row| row[..24].iter().copied())
                .collect();
            assert!(glyph.iter().filter(|&&px| px >> 16 > 200).count() >= 24);
            assert!(shields.insert(glyph));
        }
    }
}
