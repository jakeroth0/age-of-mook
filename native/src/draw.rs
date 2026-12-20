// Simple software framebuffer. Assets are RGBA, Win32's top-down DIB is BGRX.
use std::borrow::Cow;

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
pub const DEFAULT_SWATCHES: [usize; 7] = [0, 1, 2, 3, 4, 5, 6];
const CLANS: usize = DEFAULT_SWATCHES.len();
const PATCH_SIZE: usize = 2 + 3 * CLANS;
const FONT: &[u8] = include_bytes!("../assets/fonts.bin");
#[derive(Clone, Default)]
pub struct Image {
    pub w: i32,
    pub h: i32,
    pub ax: f32,
    pub ay: f32,
    density: f32,
    data: Cow<'static, [u8]>,
    owner: usize,
    patches: &'static [u8],
}
impl Image {
    fn apply_dye(&mut self, swatch: usize) {
        let from = 2 + swatch * 3;
        let data = self.data.to_mut();
        for patch in self.patches.chunks_exact(PATCH_SIZE) {
            let to = 4 * u16::from_le_bytes([patch[0], patch[1]]) as usize;
            data[to..to + 3].copy_from_slice(&patch[from..from + 3]);
        }
    }

    fn for_owner(&self, owner: usize) -> Self {
        let mut image = self.clone();
        image.owner = owner;
        image.apply_dye(DEFAULT_SWATCHES[owner]);
        image
    }
}
// One size per interface image or moving troop. Filtering is paid only on
// first use or a zoom change.
// Interpolate premultiplied colors to keep translucent edges clean against grass.
#[derive(Clone, Default)]
struct Scaled {
    size: (i32, i32),
    pixels: Vec<u8>,
}

impl Scaled {
    fn raster(&mut self, src: &Image, w: i32, h: i32) -> &[u8] {
        if self.size == (w, h) {
            return &self.pixels;
        }
        self.size = (w, h);
        self.pixels.resize((4 * w * h) as usize, 0);
        let axis = |i: i32, count: i32, size: i32| {
            let sample = (((i * 2 + 1) * count * 128 / size) - 128).clamp(0, (count - 1) * 256);
            let lower = sample / 256;
            (lower, (lower + 1).min(count - 1), (sample % 256) as u32)
        };
        for y in 0..h {
            let (y0, y1, v) = axis(y, src.h, h);
            for x in 0..w {
                let (x0, x1, u) = axis(x, src.w, w);
                let mut rgb = [0u32; 3];
                let mut alpha = 0;
                for (sx, sy, weight) in [
                    (x0, y0, (256 - u) * (256 - v)),
                    (x1, y0, u * (256 - v)),
                    (x0, y1, (256 - u) * v),
                    (x1, y1, u * v),
                ] {
                    let offset = ((sy * src.w + sx) * 4) as usize;
                    let pixel = &src.data[offset..offset + 4];
                    let a = weight * pixel[3] as u32;
                    alpha += a;
                    for k in 0..3 {
                        rgb[k] += a * pixel[k] as u32;
                    }
                }
                let i = (4 * (y * w + x)) as usize;
                self.pixels[i + 3] = ((alpha + 32768) >> 16) as u8;
                if alpha > 0 {
                    for k in 0..3 {
                        self.pixels[i + k] = ((rgb[k] + alpha / 2) / alpha) as u8;
                    }
                } else {
                    self.pixels[i..i + 3].fill(0);
                }
            }
        }
        &self.pixels
    }
}

// Separate bytes into 16-bit lanes for parallel RGBA interpolation. Each
// weighted sum fits in a lane (255 * 256 + 128) without a carry.
const LANES: u64 = 0xff_00ff_00ff_00ff;
#[derive(Clone, Copy, Default)]
pub struct Texel(u64);
impl Texel {
    #[inline]
    pub fn from_rgb(rgb: u32) -> Self {
        let c = rgb as u64;
        Self(((c & 0xff0000) << 16) | ((c & 0xff00) << 8) | (c & 0xff))
    }
    #[inline]
    pub fn rgb(self) -> u32 {
        (((self.0 >> 16) & 0xff0000) | ((self.0 >> 8) & 0xff00) | (self.0 & 0xff)) as u32
    }
    #[inline]
    pub fn mix(self, b: Self, t: u64) -> Self {
        Self(((self.0 * (256 - t) + b.0 * t + 0x80_0080_0080_0080) >> 8) & LANES)
    }
    fn premultiplied(px: &[u8]) -> Self {
        let a = px[3] as u64;
        let c = |v: u8| (v as u64 * a + 127) / 255;
        Self((a << 48) | (c(px[0]) << 32) | (c(px[1]) << 16) | c(px[2]))
    }
}

// Keep a single, transparent, one-texel border. The cropped edge of a
// building then fades out smoothly as it crosses a screen pixel.
fn bordered(image: &Image) -> Vec<Texel> {
    let stride = image.w as usize + 2;
    let mut out = vec![Texel::default(); stride * (image.h as usize + 2)];
    for (src, row) in image
        .data
        .chunks_exact(4 * (stride - 2))
        .zip(out.chunks_exact_mut(stride).skip(1))
    {
        for (px, dst) in src.chunks_exact(4).zip(&mut row[1..]) {
            *dst = Texel::premultiplied(px);
        }
    }
    // Fine mortar, crop rows and leaves use two texels per screen pixel.
    // A light separable prefilter suppresses shimmer in these small details
    // during minification. Do this once per texture, not during each pan.
    if image.density == 2. {
        let mut scratch = out.clone();
        for d in [1, stride] {
            for y in 1..=image.h as usize {
                for x in 1..=image.w as usize {
                    let k = y * stride + x;
                    scratch[k] = out[k].mix(out[k - d].mix(out[k + d], 128), 128);
                }
            }
            std::mem::swap(&mut scratch, &mut out);
        }
    }
    out
}

pub struct Canvas {
    scaled: Vec<Scaled>,
    world: Vec<Option<Vec<Texel>>>,
    pub pixels: Vec<u32>,
    pub images: Vec<Image>,
    pub palette: [u32; CLANS],
    swatches: [usize; CLANS],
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
        let mut images = vec![Image::default(); 1400 + 15 * CLANS];
        // See tools/assets.mjs for the AOM4 format. Neutral art has no patches.
        let mut raw = &include_bytes!(concat!(env!("OUT_DIR"), "/atlas.bin"))[..];
        assert_eq!(
            &raw[..4],
            b"AOM4",
            "Regenerate atlas with node native/tools/assets.mjs, farms.mjs and quake.mjs"
        );
        raw = &raw[4..];
        let palette = std::array::from_fn(|_| {
            let color = u32::from_le_bytes(raw[..4].try_into().unwrap());
            raw = &raw[4..];
            color
        });
        while !raw.is_empty() {
            let n = |i: usize| u16::from_le_bytes([raw[i * 2], raw[i * 2 + 1]]) as i32;
            let (w, h) = (n(1), n(2));
            let end = 13 + (w * h * 4) as usize;
            let count = u16::from_le_bytes([raw[11], raw[12]]) as usize;
            let next = end + count * PATCH_SIZE;
            let id = n(0) as usize;
            assert!(images[id].data.is_empty(), "duplicate sprite {id}");
            // The last four slots of each clan's landscape block contain
            // castle, blacksmith, university and monument at 1x density.
            let civic = (1300..1300 + 11 * CLANS).contains(&id) && (id - 1300) % 11 >= 7;
            let density = if (1000..1200).contains(&id) || civic {
                1.0 // UI images and the largest land buildings
            } else if id < 4 * 26 * CLANS && (8..21).contains(&((id / 4) % 26)) {
                1.25
            } else {
                2.0
            };
            images[id] = Image {
                density,
                w,
                h,
                ax: n(3) as i16 as f32 / density,
                ay: n(4) as i16 as f32 / density,
                data: Cow::Borrowed(&raw[13..end]),
                owner: raw[10] as usize,
                patches: &raw[end..next],
            };
            raw = &raw[next..];
        }
        // Only the farm and specialist poses share a base silhouette. Leave
        // every clan's prebaked default art borrowed from the executable.
        for p in 1..CLANS {
            assert!(
                images[1300 + p * 11].data.is_empty(),
                "occupied farm slot for clan {p}"
            );
            images[1300 + p * 11] = images[1300].for_owner(p);
            for pose in 0..15 {
                images[1400 + p * 15 + pose] = images[1400 + pose].for_owner(p);
            }
        }
        Self {
            pixels: vec![INK; (W * H) as usize],
            scaled: vec![Scaled::default(); images.len()],
            world: vec![None; images.len()],
            images,
            palette,
            swatches: DEFAULT_SWATCHES,
        }
    }
    pub fn player_color(&self, owner: usize) -> u32 {
        self.palette[self.swatches[owner]]
    }
    // Repaint only the two armies affected by a swap. There is no per-pixel
    // color math in the frame loop or allocation for default/neutral sprites.
    pub fn set_swatches(&mut self, swatches: [usize; CLANS]) {
        if self.swatches == swatches {
            return;
        }
        for (id, image) in self.images.iter_mut().enumerate() {
            let p = image.owner;
            if image.patches.is_empty() || self.swatches[p] == swatches[p] {
                continue;
            }
            self.scaled[id].size = (0, 0);
            self.world[id] = None;
            image.apply_dye(swatches[p]);
        }
        self.swatches = swatches;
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
        let i = &self.images[id];
        if i.w == 0 {
            return;
        }
        let w = (i.w as f32 * scale / i.density).round() as i32;
        let a = (i.ax.round() * scale).round() as i32;
        self.blit(
            id,
            (
                x - if flip { w - a } else { a },
                y - (i.ay.round() * scale).round() as i32,
                w,
                (i.h as f32 * scale / i.density).round() as i32,
            ),
            flip,
            opacity,
        )
    }
    // Inverse-map the screen pixel center directly into the source atlas.
    // Never round the foundation, anchor and image size independently: their
    // errors would add up differently on every frame of a pan or slow zoom.
    pub fn scenery(
        &mut self,
        id: usize,
        (x, y): (f32, f32),
        scale: f32,
        progress: f32,
        opacity: u32,
    ) -> i32 {
        self.world_sprite(id, (x, y), scale, progress, opacity, false)
    }
    pub fn world_sprite(
        &mut self,
        id: usize,
        (x, y): (f32, f32),
        scale: f32,
        progress: f32,
        opacity: u32,
        flip: bool,
    ) -> i32 {
        self.world_sprite_in(id, (x, y), scale, progress, opacity, flip, 0..W)
    }
    // Split rails keep the same subpixel texture coordinates on both sides
    // of the cut. Only the framebuffer span changes.
    pub fn world_sprite_in(
        &mut self,
        id: usize,
        (x, y): (f32, f32),
        scale: f32,
        progress: f32,
        opacity: u32,
        flip: bool,
        columns: std::ops::Range<i32>,
    ) -> i32 {
        let i = &self.images[id];
        let line = (y - i.ay * scale * progress).round() as i32;
        if i.w == 0 || scale <= 0. {
            return line;
        }
        let step = scale / i.density;
        let bounds = |origin: f32, length: i32, limit: i32| {
            let start = (origin - 0.5 * step).floor().max(0.) as i32;
            let end = (origin + (length as f32 + 0.5) * step)
                .ceil()
                .min(limit as f32) as i32;
            // 16.16 texel coordinates. Offset by the border and half a
            // texel to address the four samples surrounding the pixel.
            let first = (((start as f32 + 0.5 - origin) / step + 0.5) * 65536.).round() as i32;
            (start, end, first)
        };
        let anchor = if flip {
            i.w as f32 / i.density - i.ax
        } else {
            i.ax
        };
        let (origin, end, u0) = bounds(x - anchor * scale, i.w, W);
        let (l, r) = (origin.max(columns.start), end.min(columns.end));
        let (t, b, v0) = bounds(y - i.ay * scale, i.h, H);
        if l >= r || t >= b {
            return line;
        }
        let src = self.world[id].get_or_insert_with(|| bordered(i));
        let stride = (i.w + 2) as usize;
        let delta = (65536. / step).round() as i32;
        // Mirror the texel coordinate about the same floating point pivot.
        // A gate has to meet both wall faces at exactly the same zoom.
        let (u0, du) = if flip {
            (((i.w + 1) << 16) - u0, -delta)
        } else {
            (u0, delta)
        };
        let axis = |value: i32, size: i32| {
            let v = value.clamp(0, ((size + 1) << 16) - 1);
            ((v >> 16) as usize, ((v >> 8) & 255) as u64)
        };
        for row in t..b {
            let (sy, v) = axis(v0 + (row - t) * delta, i.h);
            let top = &src[sy * stride..];
            let bottom = &top[stride..];
            // Only the portion still above the scaffold is translucent.
            let alpha = if progress < 1. && row < line {
                70
            } else {
                opacity
            };
            let mut u = u0 + (l - origin) * du;
            for dst in &mut self.pixels[(row * W + l) as usize..(row * W + r) as usize] {
                let (sx, f) = axis(u, i.w);
                u += du;
                let a = top[sx].mix(top[sx + 1], f);
                let b = bottom[sx].mix(bottom[sx + 1], f);
                let mut color = a.mix(b, v);
                if alpha != 256 {
                    color = Texel(((color.0 * alpha as u64) >> 8) & LANES);
                }
                let coverage = (color.0 >> 48) as u32;
                if coverage > 0 {
                    *dst = color.rgb() + blend(*dst, 0, coverage);
                }
            }
        }
        line
    }
    pub fn blit(&mut self, id: usize, rect: Rect, flip: bool, opacity: u32) {
        let (x, y, w, h) = rect;
        let i = &self.images[id];
        if i.w == 0 || w <= 0 || h <= 0 || x >= W || y >= H || x + w <= 0 || y + h <= 0 {
            return;
        }
        let bytes = if (w, h) == (i.w, i.h) {
            i.data.as_ref()
        } else {
            self.scaled[id].raster(i, w, h)
        };
        for j in y.max(0)..(y + h).min(H) {
            let sy = j - y;
            for k in x.max(0)..(x + w).min(W) {
                let mut sx = k - x;
                if flip {
                    sx = w - 1 - sx
                }
                let pos = ((sy * w + sx) * 4) as usize;
                let d = &bytes[pos..pos + 4];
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn scaled_banner_follows_color_changes_and_reverts() {
        let mut canvas = Canvas::new();
        let render = |c: &mut Canvas| {
            c.pixels.fill(INK);
            c.sprite(32, 160, 220, 1.23, false, 256);
            c.scenery(32, (530.5, 308.25), 1.23, 1., 256);
            c.pixels.clone()
        };
        let original = render(&mut canvas);
        canvas.set_swatches([1, 0, 2, 3, 4, 5, 6]);
        let swapped = render(&mut canvas);
        for offset in [0, 400] {
            assert!((0..400).any(|y| {
                let start = (y * W + offset) as usize;
                original[start..start + 400] != swapped[start..start + 400]
            }));
        }
        canvas.set_swatches(DEFAULT_SWATCHES);
        assert_eq!(original, render(&mut canvas));
    }

    #[test]
    fn keep_walls_and_gates_track_fractional_camera_moves_and_zoom() {
        let mut c = Canvas::new();
        // Measure the center of light from the real atlas. Project adjacent
        // segments one grid tile apart on either side of the gate.
        let mut center = |id: usize, flip: bool, x: f32, y: f32, zoom: f32| {
            c.rect((0, 0, 320, 320), 0);
            let wall = match id {
                1304 => Some(1303), // palisade and timber gate
                1306 => Some(1305), // stone wall and gatehouse
                _ => None,
            };
            let dx = if flip { -33. } else { 33. };
            if let Some(w) = wall {
                c.world_sprite(w, (x - dx * zoom, y - 17. * zoom), zoom, 1., 256, flip);
            }
            c.world_sprite(id, (x, y), zoom, 1., 256, flip);
            if let Some(w) = wall {
                c.world_sprite(w, (x + dx * zoom, y + 17. * zoom), zoom, 1., 256, flip);
            }
            let (mut sx, mut sy, mut mass) = (0u64, 0u64, 0u64);
            for (row, pixels) in c.pixels.chunks_exact(W as usize).take(320).enumerate() {
                for (col, &p) in pixels[..320].iter().enumerate() {
                    let light = ((p & 255) + ((p >> 8) & 255) + ((p >> 16) & 255)) as u64;
                    sx += light * col as u64;
                    sy += light * row as u64;
                    mass += light;
                }
            }
            assert!(mass > 0);
            (
                (sx as f32 / mass as f32 + 0.5 - x) / zoom,
                (sy as f32 / mass as f32 + 0.5 - y) / zoom,
            )
        };
        for (id, flip) in [
            (32, false),
            (1304, false),
            (1304, true),
            (1306, false),
            (1306, true),
        ] {
            let base = center(id, flip, 160., 246., 1.4);
            for frame in 1..=16 {
                let f = frame as f32;
                let z = 1.4 + f * 0.002;
                let (x, y) = center(id, flip, 160. + f * 0.125, 246. - f * 0.15, z);
                let dx = (x - base.0).abs() * z;
                let dy = (y - base.1).abs() * z;
                assert!(
                    dx < 0.1 && dy < 0.1,
                    "{id} flip={flip} drifts by ({dx},{dy}) px at frame {frame}"
                );
            }
        }
    }

    #[test]
    fn subpixel_edges_are_premultiplied_and_clipped() {
        let mut c = Canvas::new();
        c.images[999] = Image {
            w: 2,
            h: 1,
            density: 1.,
            data: Cow::Borrowed(&[255, 0, 0, 255, 0, 255, 0, 0]),
            ..Image::default()
        };
        c.pixels.fill(0);
        c.scenery(999, (-0.5, 0.), 1., 1., 256);
        assert_eq!(c.pixels[0], 0x800000);
        assert_eq!(c.pixels[1], 0);
        c.scenery(999, (W as f32 - 0.5, H as f32 - 0.5), 1., 1., 256);
        assert_eq!(c.pixels.last(), Some(&0x400000));
    }

    #[test]
    fn every_swatch_has_a_visible_area_on_every_pose_and_structure() {
        let mut c = Canvas::new();
        for shift in 0..CLANS {
            c.set_swatches(DEFAULT_SWATCHES.map(|i| (i + shift) % CLANS));
            for (id, image) in c.images.iter().enumerate() {
                if image.patches.is_empty() {
                    continue;
                }
                // Check the rendered color against the actual swatch. Do not
                // count edges with low opacity, dark folds or fixed details.
                let swatch = c.swatches[image.owner];
                let target = c.palette[swatch].to_be_bytes();
                let solid = image.data.chunks_exact(4).filter(|px| px[3] >= 128).count();
                let mut accent = 0;
                for patch in image.patches.chunks_exact(PATCH_SIZE) {
                    let i = 4 * u16::from_le_bytes([patch[0], patch[1]]) as usize;
                    let px = &image.data[i..i + 4];
                    let from = 2 + swatch * 3;
                    assert_eq!(&px[..3], &patch[from..from + 3]);
                    let distance: i32 = (0..3)
                        .map(|ch| (px[ch] as i32 - target[ch + 1] as i32).pow(2))
                        .sum();
                    if px[3] >= 128 && distance <= 75 * 75 {
                        accent += 1;
                    }
                }
                // Small figures need proportionally more color at game zoom.
                let troop = id == 900
                    || id >= 1400
                    || (1200..1200 + 8 * CLANS).contains(&id)
                    || (id < 4 * 26 * CLANS && (id / 4) % 26 < 8);
                let required = if troop {
                    24.max(solid * 3 / 100)
                } else {
                    60.max(solid * 15 / 1000)
                };
                assert!(
                    accent >= required,
                    "sprite {id} swatch {swatch}: only {accent} of {solid} pixels carry the accent"
                );
            }
        }
    }

    #[test]
    fn roster_cards_currencies_and_landscape_slots_are_distinct() {
        let c = Canvas::new();
        for p in 0..CLANS {
            for (base, w, h) in [
                (1000, 320, 432),
                (1060, 99, 135),
                (1020, 40, 40),
                (1030, 40, 40),
                (940, 64, 64),
            ] {
                let image = &c.images[base + p];
                assert_eq!((image.w, image.h), (w, h));
                assert!(
                    image.data.chunks_exact(4).any(|pixel| pixel[3] > 0),
                    "empty sprite {}",
                    base + p
                );
                for prior in 0..p {
                    assert!(
                        image.data != c.images[base + prior].data,
                        "sprite {} duplicates {}",
                        base + p,
                        base + prior
                    );
                }
            }
        }
        // The shared farm copy for Davis used to fall on the hunted deer ID.
        assert_eq!(c.images[1366].owner, 6);
        for id in [1377, 1378] {
            assert_eq!(c.images[id].owner, 255);
            assert!(!c.images[id].data.is_empty());
        }
    }

    #[test]
    fn matching_dyes_preserve_every_clans_architecture() {
        let mut c = Canvas::new();
        c.set_swatches([0; CLANS]);
        // Compare each building with the same building in every other clan.
        // Exclude Heron's exclusive military school (15) and the shared farm.
        let unique = |base: usize, stride: usize, density: f32| {
            for clan in 0..CLANS {
                let id = base + clan * stride;
                let image = &c.images[id];
                assert_eq!(image.owner, clan);
                assert_eq!(image.density, density);
                assert!(!image.data.is_empty(), "empty building {id}");
                for other in 0..clan {
                    let prior = base + other * stride;
                    assert!(
                        image.data != c.images[prior].data,
                        "building {id} duplicates {prior} after a color change"
                    );
                }
            }
        };
        for kind in (8..15).chain(16..21) {
            unique(4 * kind, 4 * 26, 1.25);
        }
        for kind in 3..11 {
            unique(1300 + kind, 11, if kind >= 7 { 1. } else { 2. });
        }
    }

    #[test]
    fn all_armies_have_reversible_accents_and_neutral_images_are_unchanged() {
        let mut c = Canvas::new();
        assert_eq!(
            c.palette,
            [0xa3e635, 0x183b78, 0xf58224, 0x14b8a6, 0xf472b6, 0x974be3, 0xdc3545]
        );
        let before = c.images.clone();
        for p in 0..CLANS {
            for image in &before[1400 + 15 * p..1400 + 15 * (p + 1)] {
                assert_eq!(image.owner, p);
                assert!(!image.patches.is_empty());
            }
            for k in [0, 3, 4, 5, 6, 7, 8, 9, 10] {
                let image = &before[1300 + 11 * p + k];
                assert_eq!(image.owner, p);
                assert!(!image.patches.is_empty());
            }
            // A separate recovery slot extends the original four-pose layout.
            for k in 0..8 {
                let recovery = &before[1200 + p * 8 + k];
                assert_eq!(recovery.owner, p);
                assert!(!recovery.patches.is_empty());
            }
            for k in 0..21 {
                for pose in 0..if k < 8 { 4 } else { 1 } {
                    let image = &before[4 * (26 * p + k) + pose];
                    assert_eq!(image.owner, p);
                    assert!(!image.patches.is_empty(), "clan {p} kind {k} pose {pose}");
                }
            }
        }
        assert!(!before[900].patches.is_empty()); // Heron's early siege engine
        for shift in 1..CLANS {
            c.set_swatches(DEFAULT_SWATCHES.map(|i| (i + shift) % CLANS));
            for (id, image) in c.images.iter().enumerate() {
                let original = &before[id];
                if original.patches.is_empty() {
                    assert!(image.data == original.data, "changed neutral image {id}");
                } else {
                    assert!(image.data != original.data, "missing accent on image {id}");
                    assert!(image.data.iter().skip(3).step_by(4).eq(original
                        .data
                        .iter()
                        .skip(3)
                        .step_by(4)));
                }
            }
        }
        c.set_swatches(DEFAULT_SWATCHES);
        for (id, image) in c.images.iter().enumerate() {
            assert!(image.data == before[id].data, "did not restore image {id}");
        }
    }
}
