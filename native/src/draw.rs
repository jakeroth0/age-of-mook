// Simple software framebuffer. Assets are RGBA, Win32's top-down DIB is BGRX.
pub const W: i32 = 1280;
pub const H: i32 = 720;
pub const INK: u32 = 0x0b151f;
pub const PANEL: u32 = 0x142533;
pub const BORDER: u32 = 0x51606a;
pub const GOLD: u32 = 0xe8c27c;
pub const PAPER: u32 = 0xfff6df;
pub const SOFT: u32 = 0xb2c3cb;
pub const SEA: u32 = 0x80dfcd;
pub const RED: u32 = 0xff9384;
pub const COLORS: [u32; 6] = [0x429bfa, 0xf05c50, 0xffbf3c, 0x62c771, 0xb084ff, 0xff80bf];
const FONT: &[u8] = include_bytes!("../assets/fonts.bin");
#[derive(Clone, Copy)]
pub struct Image {
    pub w: i32,
    pub h: i32,
    pub ax: i32,
    pub ay: i32,
    data: &'static [u8],
}
pub struct Canvas {
    pub pixels: Vec<u32>,
    pub images: Vec<Image>,
}
#[inline]
pub fn blend(dst: u32, src: u32, a: u32) -> u32 {
    if a >= 255 {
        return src;
    }
    let rb = 0xff00ff;
    let g = 0xff00;
    ((((src & rb) * a + (dst & rb) * (256 - a)) >> 8) & rb)
        | ((((src & g) * a + (dst & g) * (256 - a)) >> 8) & g)
}
pub type Rect = (i32, i32, i32, i32);
pub fn inside((x, y, w, h): Rect, (a, b): (i32, i32)) -> bool {
    a >= x && b >= y && a < x + w && b < y + h
}
impl Canvas {
    pub fn new() -> Self {
        let mut images = vec![
            Image {
                w: 0,
                h: 0,
                ax: 0,
                ay: 0,
                data: &[]
            };
            1050
        ];
        let mut raw = &include_bytes!("../assets/atlas.bin")[..];
        while !raw.is_empty() {
            let n = |i: usize| u16::from_le_bytes([raw[i * 2], raw[i * 2 + 1]]) as i32;
            let (w, h) = (n(1), n(2));
            let end = 10 + (w * h * 4) as usize;
            images[n(0) as usize] = Image {
                w,
                h,
                ax: n(3) as i16 as i32,
                ay: n(4) as i16 as i32,
                data: &raw[10..end],
            };
            raw = &raw[end..];
        }
        Self {
            pixels: vec![INK; (W * H) as usize],
            images,
        }
    }
    pub fn rect(&mut self, (x, y, w, h): Rect, color: u32) {
        let l = x.clamp(0, W);
        let r = (x + w).clamp(0, W);
        if l >= r {
            return;
        }
        for j in y.max(0)..(y + h).min(H) {
            self.pixels[(j * W + l) as usize..(j * W + r) as usize].fill(color)
        }
    }
    pub fn shade(&mut self, (x, y, w, h): Rect, col: u32, a: u32) {
        let l = x.clamp(0, W);
        let r = (x + w).clamp(0, W);
        if l >= r {
            return;
        }
        for j in y.max(0)..(y + h).min(H) {
            for pixel in &mut self.pixels[(j * W + l) as usize..(j * W + r) as usize] {
                *pixel = blend(*pixel, col, a)
            }
        }
    }
    pub fn border(&mut self, (x, y, w, h): Rect, color: u32) {
        self.rect((x, y, w, 1), color);
        self.rect((x, y + h - 1, w, 1), color);
        self.rect((x, y, 1, h), color);
        self.rect((x + w - 1, y, 1, h), color);
    }
    pub fn oval(&mut self, x: i32, y: i32, rx: i32, ry: i32, color: u32, alpha: u32, ring: bool) {
        for j in -ry..=ry {
            let d = (rx as f32 * (1.0 - (j as f32 / ry.max(1) as f32).powi(2)).max(0.).sqrt())
                .round() as i32;
            if ring && j.abs() < ry - 1 {
                let wd = if j.abs() >= ry - 2 { 4 } else { 2 };
                self.shade((x - d, y + j, wd, 1), color, alpha);
                self.shade((x + d - wd + 1, y + j, wd, 1), color, alpha)
            } else {
                self.shade((x - d, y + j, 2 * d + 1, 1), color, alpha)
            }
        }
    }
    pub fn line(&mut self, from: (i32, i32), to: (i32, i32), color: u32) {
        let (dx, dy) = (to.0 - from.0, to.1 - from.1);
        let n = dx.abs().max(dy.abs()).max(1);
        for t in 0..=n {
            let (x, y) = (from.0 + dx * t / n, from.1 + dy * t / n);
            if inside((0, 0, W, H), (x, y)) {
                self.pixels[(y * W + x) as usize] = color
            }
        }
    }
    pub fn sprite(&mut self, id: usize, x: i32, y: i32, scale: f32, flip: bool, opacity: u32) {
        let i = self.images[id];
        let w = (i.w as f32 * scale).round() as i32;
        let a = (i.ax as f32 * scale).round() as i32;
        self.blit(
            id,
            (
                x - if flip { w - a } else { a },
                y - (i.ay as f32 * scale).round() as i32,
                w,
                (i.h as f32 * scale).round() as i32,
            ),
            flip,
            opacity,
        )
    }
    pub fn blit(&mut self, id: usize, (x, y, w, h): Rect, flip: bool, opacity: u32) {
        let i = self.images[id];
        if i.w == 0 || x >= W || y >= H || x + w <= 0 || y + h <= 0 {
            return;
        }
        for j in y.max(0)..(y + h).min(H) {
            let sy = (j - y) * i.h / h;
            for k in x.max(0)..(x + w).min(W) {
                let mut sx = (k - x) * i.w / w;
                if flip {
                    sx = i.w - 1 - sx
                }
                let pos = ((sy * i.w + sx) * 4) as usize;
                let d = &i.data[pos..pos + 4];
                let a = (d[3] as u32 * opacity) >> 8;
                if a == 0 {
                    continue;
                }
                let c = ((d[0] as u32) << 16) | ((d[1] as u32) << 8) | d[2] as u32;
                let out = &mut self.pixels[(j * W + k) as usize];
                *out = blend(*out, c, a)
            }
        }
    }
    fn glyph(ch: u8, face: usize) -> (&'static [u8], f32) {
        let pos = (face * 95 + (ch.clamp(32, 126) - 32) as usize) * 6402;
        (
            &FONT[pos + 2..pos + 6402],
            u16::from_le_bytes([FONT[pos], FONT[pos + 1]]) as f32 / 768.,
        )
    }
    pub fn width(s: &str, size: i32, face: usize) -> i32 {
        s.bytes()
            .map(|ch| Self::glyph(ch, face).1 * size as f32)
            .sum::<f32>()
            .ceil() as i32
    }
    pub fn text(&mut self, x: i32, y: i32, s: &str, size: i32, color: u32, face: usize) {
        let mut px = x as f32;
        let scale = 48. / size as f32;
        for ch in s.bytes() {
            let (data, adv) = Self::glyph(ch, face);
            if ch != 32 {
                let left = px.round() as i32;
                for j in -size..size / 2 {
                    let yy = y + j;
                    if yy < 0 || yy >= H {
                        continue;
                    }
                    let by = 61. + j as f32 * scale;
                    let sy = by as i32;
                    if !(0..79).contains(&sy) {
                        continue;
                    }
                    for k in -(size / 8)..(adv * size as f32).ceil() as i32 + size / 8 {
                        let xx = left + k;
                        if xx < 0 || xx >= W {
                            continue;
                        }
                        let bx = 8. + k as f32 * scale;
                        let sx = bx as i32;
                        if !(0..79).contains(&sx) {
                            continue;
                        }
                        let offset = (sy * 80 + sx) as usize;
                        let (u, v) = ((bx.fract() * 256.) as u32, (by.fract() * 256.) as u32);
                        let row = |t: usize| data[t] as u32 * (256 - u) + data[t + 1] as u32 * u;
                        let alpha = (row(offset) * (256 - v) + row(offset + 80) * v) >> 16;
                        if alpha > 0 {
                            let p = &mut self.pixels[(yy * W + xx) as usize];
                            *p = blend(*p, color, alpha)
                        }
                    }
                }
            }
            px += adv * size as f32;
        }
    }
    pub fn center(&mut self, x: i32, y: i32, s: &str, size: i32, color: u32, face: usize) {
        self.text(x - Self::width(s, size, face) / 2, y, s, size, color, face)
    }
    pub fn save(&self, path: &str) {
        use std::io::Write;
        let mut f = std::io::BufWriter::new(std::fs::File::create(path).unwrap());
        write!(f, "P6\n{} {}\n255\n", W, H).unwrap();
        for p in &self.pixels {
            f.write_all(&[(p >> 16) as u8, (p >> 8) as u8, *p as u8])
                .unwrap()
        }
    }
}
