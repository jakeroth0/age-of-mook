//! Husky's hand is an overlay, not a pause screen. Carry the card ID as well
//! as its slot all the way to the simulation so stale clicks can't spend mana.
use super::*;
use crate::cards::CARDS;
use std::f32::consts::TAU;

const TRAY: Rect = (205, 323, 823, 393);
const CLOSE: Rect = (932, 337, 80, 29);
const MANA: u32 = 0xbdacff;

fn accent(id: usize) -> u32 {
    match CARDS[id].school {
        "Ember" => 0xffaa67,
        "Grove" => 0x7fe7af,
        _ => 0x8bdcff,
    }
}

fn frame(slot: usize) -> Rect {
    (221 + slot as i32 * 267, 379, 257, 279)
}
fn redraw(slot: usize) -> Rect {
    (frame(slot).0 + 12, 614, 233, 33)
}

impl App {
    pub(super) fn spell_key(&mut self, key: usize) -> bool {
        if self.me != 4 || self.game.players[4].dead {
            return false;
        }
        match key {
            27 if matches!(self.cursor, Some(Grimoire | Spell(_, _))) => {
                self.cursor = None;
                self.drag = None;
                self.until = 0.;
            }
            75 => self.action(Grimoire),
            49..=51 if self.cursor == Some(Grimoire) => {
                let slot = key - 49;
                self.action(Spell(slot, self.game.players[4].book.hand[slot]));
            }
            52..=57 if self.cursor == Some(Grimoire) => {}
            _ => return false,
        }
        true
    }

    pub(super) fn book_click(&mut self) -> bool {
        if inside(CLOSE, self.pos) {
            self.action(Grimoire);
        } else if inside(TRAY, self.pos) {
            for (slot, id) in self.game.players[4].book.hand.into_iter().enumerate() {
                if inside(redraw(slot), self.pos) {
                    self.action(Cycle(slot, id));
                    break;
                }
                if inside(frame(slot), self.pos) && self.pos.1 < 610 {
                    self.action(Spell(slot, id));
                    break;
                }
            }
        } else if self.pos.1 >= TOP && !inside(FRAME, self.pos) && self.pos.0 < BOOK_BUTTON.0 {
            // Clicking exposed terrain dismisses the book without ordering troops.
            self.action(Grimoire);
        } else {
            return false;
        }
        true
    }

    pub(super) fn arm_flash(&mut self) {
        let p = &self.game.players[4];
        if p.dead {
            return;
        }
        let wait = p.cooldown.max(p.book.lock);
        if wait > 0 {
            self.note(&format!("Camera Flash is ready in {}s.", wait.div_ceil(10)));
        } else if p.book.mana < 5 {
            self.note("Camera Flash needs 5 mana.");
        } else {
            self.until = 0.;
            self.cursor = Some(Power);
        }
    }

    pub(super) fn book_action(&mut self, action: Action) {
        if self.me != 4 || self.game.players[4].dead {
            return;
        }
        self.until = 0.;
        let b = &self.game.players[4].book;
        match action {
            Grimoire => {
                self.cursor = (self.cursor != Some(Grimoire)).then_some(Grimoire);
                self.sound.cue(0);
            }
            Spell(slot, id) if b.hand.get(slot) == Some(&id) => {
                if b.lock > 0 {
                    self.note(&format!("Spells recharge in {}s.", b.lock.div_ceil(10)));
                } else if b.mana < CARDS[id].cost {
                    self.note(&format!(
                        "{} needs {} more mana.",
                        CARDS[id].name,
                        CARDS[id].cost - b.mana
                    ));
                } else {
                    // Synchronize fog with the simulation before the first target preview.
                    self.discover();
                    self.cursor = Some(action);
                }
            }
            Cycle(slot, id) => match self.game.cycle_card(slot, id) {
                Ok(()) => {
                    self.sound.cue(0);
                    self.note(&format!(
                        "Cycled {}. Drew {}.",
                        CARDS[id].name, CARDS[self.game.players[4].book.hand[slot]].name
                    ));
                }
                Err(msg) => self.note(msg),
            },
            _ => {}
        }
    }

    pub(super) fn cast_card(&mut self, slot: usize, id: usize, x: f32, y: f32) {
        match self.game.spell(slot, id, x, y) {
            Ok(()) => {
                self.sound.spell(id);
                self.note(&format!(
                    "Cast {}. Drew {}.",
                    CARDS[id].name, CARDS[self.game.players[4].book.hand[slot]].name
                ));
            }
            Err(msg) => {
                self.cursor = Some(Spell(slot, id));
                self.note(msg);
            }
        }
    }

    pub(super) fn magic_bar(&mut self, c: &mut Canvas) {
        let p = &self.game.players[4];
        let b = &p.book;
        let cap = 4 + p.age;
        let wait = p.cooldown.max(b.lock);
        let r = BOOK_BUTTON;
        let open = self.cursor == Some(Grimoire);
        tab(c, r, inside(r, self.pos), open, false);
        self.controls.push((r, Grimoire));
        let label = if open {
            "K   Close book"
        } else {
            "K   Spellbook"
        };
        c.text(1089, 628, label, 15, PAPER, 1);
        c.text(1218, 628, &format!("{} / {}", b.mana, cap), 16, MANA, 1);
        let w = 177 / (cap as i32);
        for i in 0..cap {
            let x = 1089 + i as i32 * w;
            let r = (x, 635, w - 3, 6);
            c.rect(r, INK);
            if i < b.mana {
                panel(c, r, 0xe4d7ff, 0x8061d8);
            } else if i == b.mana {
                c.rect(
                    (x, 635, (w - 3) * b.regen.min(100) as i32 / 100, 6),
                    0x6d60a4,
                );
            }
            c.border(r, if i < b.mana { MANA } else { BORDER });
        }
        let status = if wait > 0 {
            format!("{}s", wait.div_ceil(10))
        } else {
            "5 mana".into()
        };
        let ready = wait == 0 && b.mana >= 5;
        self.button(
            c,
            self.power_rect(),
            Power,
            &format!("R   Camera Flash    /    {status}"),
            if ready { 2 } else { 0 },
        );
        if inside(self.power_rect(), self.pos) {
            self.hint = "Blind troops for 2s and defenses for 6s. Shared recovery 4s.".into();
        } else if inside(r, self.pos) {
            self.hint =
                "K   Open your hand   /   +1 mana every 10s   /   +1 capacity each age".into();
        }
    }

    pub(super) fn draw_grimoire(&self, c: &mut Canvas) {
        let p = &self.game.players[4];
        let b = &p.book;
        c.shade((197, 315, 839, 405), INK, 105);
        panel(c, TRAY, 0x292844, 0x0f1925);
        c.border(TRAY, BRASS);
        c.border((209, 327, 815, 385), 0x51414a);
        c.text(225, 361, "Husky's Spellbook", 23, PAPER, 2);
        let charge = if b.mana == 4 + p.age {
            "Full".into()
        } else {
            format!("+1 in {}s", 100u32.saturating_sub(b.regen).div_ceil(10))
        };
        c.text(
            517,
            358,
            &format!("Mana  {} / {}    {}", b.mana, 4 + p.age, charge),
            17,
            MANA,
            1,
        );
        c.text(
            728,
            358,
            &format!("Draw  {}      Discard  {}", b.draw.len(), b.discard.len()),
            16,
            SOFT,
            1,
        );
        tab(c, CLOSE, inside(CLOSE, self.pos), false, false);
        c.center(972, 357, "Esc   x", 15, PAPER, 1);
        for (slot, id) in b.hand.into_iter().enumerate() {
            let card = CARDS[id];
            let tint = accent(id);
            let r = frame(slot);
            let (x, y, w, h) = r;
            let mid = x + w / 2;
            let hover = inside(r, self.pos) && self.pos.1 < 610;
            let live = b.lock == 0 && b.mana >= card.cost;
            let line = if hover && live {
                PAPER
            } else if live {
                tint
            } else {
                BORDER
            };
            c.rect((x + 3, y + 4, w, h), INK);
            panel(c, r, blend(SLATE, tint, if hover { 65 } else { 24 }), INK);
            c.border(r, line);
            c.border((x + 3, y + 3, w - 6, h - 6), blend(INK, line, 100));
            c.rect((x + 12, y + 11, 23, 23), INK);
            c.border((x + 12, y + 11, 23, 23), line);
            c.center(x + 23, y + 28, &(slot + 1).to_string(), 16, PAPER, 1);
            c.center(mid - 6, y + 29, card.name, 21, PAPER, 1);
            c.oval(x + 230, y + 23, 15, 15, 0x25194c, 255, false);
            c.oval(
                x + 230,
                y + 23,
                15,
                15,
                if b.mana < card.cost { RED } else { MANA },
                255,
                true,
            );
            c.center(x + 230, y + 29, &card.cost.to_string(), 17, PAPER, 1);

            landscape(c, x + 12, y + 45, id);
            c.border((x + 11, y + 44, 235, 100), blend(INK, tint, 165));
            if !live {
                c.shade((x + 12, y + 45, 233, 98), INK, 95);
            }
            let state = if b.lock > 0 {
                format!("Ready in {}s", b.lock.div_ceil(10))
            } else if b.mana < card.cost {
                format!("Need {} more mana", card.cost - b.mana)
            } else {
                format!("{} mana", card.cost)
            };
            c.center(
                mid,
                y + 165,
                &format!("{}     /     {state}", card.school),
                15,
                if live { tint } else { RED },
                1,
            );
            let mut line = String::new();
            let mut baseline = y + 187;
            for word in card.desc.split_whitespace() {
                let longer = format!("{line} {word}");
                if Canvas::width(&longer, 16, 0) > w - 30 {
                    c.center(mid, baseline, &line, 16, PAPER, 0);
                    baseline += 19;
                    line = word.to_string();
                } else {
                    line = longer.trim_start().into();
                }
            }
            c.center(mid, baseline, &line, 16, PAPER, 0);
            let r = redraw(slot);
            let can_cycle = b.cycle == 0;
            tab(c, r, inside(r, self.pos) && can_cycle, false, false);
            let text = if can_cycle {
                "Cycle free".to_string()
            } else {
                format!("Cycle in {}s", b.cycle.div_ceil(10))
            };
            c.center(
                mid,
                r.1 + 22,
                &text,
                15,
                if can_cycle { GOLD } else { SOFT },
                1,
            );
        }
        let msg = if self.until > self.elapsed {
            self.tip.as_str()
        } else {
            "Pick a card or press 1 / 2 / 3 to aim.    Cycle one card every 20s.    Battle continues."
        };
        c.center(617, 691, msg, fit(msg, 16, 773, 1), GOLD, 1);
    }

    pub(super) fn aim_instruction(&self, id: usize) -> String {
        let card = CARDS[id];
        format!(
            "{}   /   {}   /   Click to cast   /   Right-click to cancel",
            card.name, card.desc
        )
    }

    pub(super) fn spell_target(&self, c: &mut Canvas, id: usize) {
        let (x, y) = self.pos;
        let (u, v) = self.unproject(self.pos);
        let targets = self.game.spell_targets(id, u, v);
        let tint = if targets.is_empty() { RED } else { accent(id) };
        let radius = CARDS[id].radius * self.zoom;
        let (rx, ry) = (
            (radius * 46.67).round() as i32,
            (radius * 24.04).round() as i32,
        );
        c.oval(x, y, rx, ry, tint, 30, false);
        // Join the rim explicitly. Scanline ovals leave gaps at shallow angles.
        let mut last = (x + rx, y);
        for i in 1..=96 {
            let angle = i as f32 * TAU / 96.;
            let nx = x + (angle.cos() * rx as f32).round() as i32;
            let ny = y + (angle.sin() * ry as f32).round() as i32;
            c.line((last.0, last.1 + 1), (nx, ny + 1), INK);
            c.line(last, (nx, ny), tint);
            last = (nx, ny);
        }
        for (dx, dy) in [(0, ry), (0, -ry), (rx, 0), (-rx, 0), (0, 0)] {
            spark(c, x + dx, y + dy, tint, 235);
        }
        let caption = match targets.len() {
            0 if !self.game.point_in_sight(self.me, u, v) => "Scout first".into(),
            0 => "No targets".into(),
            1 => "1 target".into(),
            n => format!("{n} targets"),
        };
        let cx = x.clamp(66, W - 66);
        let cy = if y > 125 { y - 46 } else { y + 36 };
        c.shade((cx - 56, cy - 14, 112, 27), INK, 217);
        c.center(cx, cy + 5, &caption, 15, tint, 1);
        for idx in targets {
            let e = &self.game.entities[idx];
            if self.visible(e) {
                let (u, v) = self.world_position(e);
                let (a, b) = self.project(u, v);
                c.oval(a, b, 16, 8, tint, 250, true);
            }
        }
    }

    pub(super) fn spell_status(&self, c: &mut Canvas, e: &Entity, x: i32, top: i32) {
        if e.shield > 0 && e.shield_until >= self.game.tick {
            c.oval(x - 12, top - 8, 7, 7, INK, 218, false);
            for j in 0..9 {
                let w = 4 - (j - 4_i32).max(0);
                c.rect((x - 12 - w, top - 12 + j, 2 * w + 1, 1), accent(5));
                c.rect((x - 12 - w, top - 12 + j, w, 1), 0x5087cf);
            }
        }
        if e.trail_until > 0 && e.trail_until >= self.game.tick {
            c.oval(x + 12, top - 8, 7, 7, INK, 218, false);
            for i in [8, 12] {
                c.line((x + i, top - 11), (x + i + 3, top - 8), accent(3));
                c.line((x + i, top - 5), (x + i + 3, top - 8), accent(3));
            }
        }
    }

    pub(super) fn spell_fx(&self, c: &mut Canvas) {
        for fx in self.game.spell_fx.iter().flatten() {
            let (u, v) = fx.at;
            let Some(age) = self.game.tick.checked_sub(fx.tick) else {
                continue;
            };
            if age >= 14
                || !(0.0..80.).contains(&u)
                || !(0.0..80.).contains(&v)
                || self.seen[v as usize * 80 + u as usize] != 2
            {
                continue;
            }
            let (x, y) = self.project(u, v);
            let t = (age as f32 + self.phase) / 14.;
            let tint = accent(fx.card);
            let fade = (255. * (1. - t)) as u32;
            let r = CARDS[fx.card].radius * 46.67 * self.zoom;
            let ring = (r * (1. - (1. - t).powi(3))) as i32;
            c.oval(x, y, ring, ring * 17 / 33, tint, fade / 5, false);
            c.oval(x, y, ring, ring * 17 / 33, tint, fade, true);
            for i in 0..24 {
                let a = i as f32 * TAU / 24. + t * 1.3;
                let dist = ring as f32 * (0.45 + 0.55 * ((i * 17) % 23) as f32 / 23.);
                let tx = x + (a.cos() * dist) as i32;
                let ty = y + (a.sin() * dist * 0.515) as i32;
                let lift = (t * (35 + i * 7 % 63) as f32 * self.zoom) as i32;
                match CARDS[fx.card].school {
                    "Ember" => {
                        c.oval(tx, ty - lift, 5, 11, tint, fade / 2, false);
                        c.oval(tx, ty - lift + 3, 2, 5, PAPER, fade, false);
                    }
                    "Grove" => spark(c, tx, ty - lift, tint, fade),
                    _ => {
                        let h = ((TAU * 0.5 * t).sin() * 30. * self.zoom) as i32;
                        for j in 0..h {
                            let w = (h - j) / 6 + 1;
                            c.shade((tx - w + j / 5, ty - j, w * 2, 1), tint, fade * 3 / 4);
                            c.shade((tx + j / 5, ty - j, w, 1), PAPER, fade / 2);
                        }
                    }
                }
            }
        }
    }
}

fn spark(c: &mut Canvas, x: i32, y: i32, tint: u32, alpha: u32) {
    c.oval(x, y, 9, 9, tint, alpha / 4, false);
    c.shade((x - 6, y, 13, 1), tint, alpha);
    c.shade((x, y - 8, 1, 17), tint, alpha);
    c.shade((x - 1, y - 1, 3, 3), PAPER, alpha);
}

// Paint small panoramic vignettes directly into the card windows. Fixed seeds
// keep the silhouettes and motes stable across frames, even during a pan.
fn landscape(c: &mut Canvas, x: i32, y: i32, id: usize) {
    let (night, horizon, light) = match id {
        0 => (0x41182c, 0xff7a32, 0xffd674),
        1 => (0x092331, 0x42bbae, 0xffab52),
        2 => (0x131d48, 0x659fef, 0xbfffff),
        3 => (0x0d3234, 0x80bd7a, 0xe1ff9e),
        4 => (0x1d1331, 0xe44e31, 0xffd583),
        _ => (0x17183c, 0x8477d6, 0x87eeff),
    };
    let mid = x + 116;
    let horizon_y = y + 73;
    for j in 0..98 {
        c.rect(
            (x, y + j, 233, 1),
            blend(night, horizon, (255 - (j - 73_i32).abs() * 4).max(0) as u32),
        );
    }
    for i in 0..75 {
        let u = (i * 37 + i * i * 33) % 229;
        let v = (i * 53 + i * i * 7) % 54;
        c.shade(
            (x + 2 + u, y + 1 + v, 1 + i % 2, 1),
            PAPER,
            70 + (i % 5) as u32 * 32,
        );
    }
    for r in (1..=17).rev() {
        c.oval(mid, y + 44, r * 6, r * 2, light, 16, false);
    }
    if id == 0 {
        for i in 0..125 {
            let a = i as f32 * TAU / 125.;
            let point = |radius: f32| {
                (
                    mid + (a.cos() * radius) as i32,
                    y + 42 + (a.sin() * radius) as i32,
                )
            };
            c.line(
                point(24.),
                point(26. + (i * i * 67 % 12) as f32),
                blend(horizon, light, (i % 11 * 20) as u32),
            );
        }
        c.oval(mid, y + 42, 26, 26, light, 255, false);
        c.oval(mid, y + 42, 24, 24, PAPER, 255, false);
        c.oval(mid, y + 42, 22, 22, 0x381122, 255, false);
        c.oval(mid, y + 42, 20, 20, 0x201325, 255, false);
        spark(c, mid + 19, y + 28, PAPER, 255);
    } else if id != 4 {
        c.oval(mid - 45, y + 23, 9, 9, PAPER, 225, false);
        c.oval(
            mid - 42,
            y + 21,
            9,
            9,
            blend(night, horizon, 55),
            255,
            false,
        );
    }
    for layer in 0..3 {
        let color = blend(INK, night, 125);
        let color = blend(color, horizon, [117, 62, 14][layer]);
        for u in 0..233 {
            let a = (u + layer as i32 * 77 + 13 * id as i32) as f32;
            let ridge = (a * 0.067).sin() * 7. + (a * 0.24).sin() * 2.4 + (a * 2.43).sin() * 1.7;
            let top =
                69 + (layer as i32 * 8) - (u - 116_i32).abs() / (3 + layer as i32) + ridge as i32;
            if top < 75 + 6 * layer as i32 {
                c.rect((x + u, y + top, 1, 75 + layer as i32 * 6 - top), color);
                if layer == 0 {
                    c.shade((x + u, y + top, 1, 3), PAPER, 72);
                }
            }
        }
    }
    for i in 0..33 {
        let j = i * 103 % 22;
        let wide = 5 + i * 17 % 22;
        c.shade(
            (mid - wide / 2 + (i * 7 % 13) - 6, horizon_y + j, wide, 1),
            light,
            154,
        );
    }
    for u in 0..233 {
        let h = 6 + (u - 116_i32).abs() / 14 + (u * 43 % 3);
        c.rect((x + u, y + 98 - h, 1, h), 0x0a1621);
    }
    for sign in [-1, 1] {
        for i in 0..8 {
            let u = mid + sign * (53 + i * 8);
            let h = 14 + i * 6 + (i * 37 + sign + id as i32 * 3) % 11;
            for j in 0..h {
                let w = (j * 12 / h + 1) * (4 + j % 8) / 11;
                c.rect((u - w, y + 90 - h + j, w * 2 + 1, 1), 0x0a1621);
            }
        }
    }
    match id {
        0 => {}
        1 => {
            for j in 0..29 {
                c.rect((mid - 40 - j / 2, y + 58 + j, 1 + 2 * j, 1), 0x174448);
                c.rect((mid - 40 - j / 2, y + 58 + j, 1 + j, 1), 0x4fa58b);
                c.rect((mid - 40 - j / 3, y + 58 + j, 1 + 2 * j / 3, 1), 0x121f2b);
            }
            c.oval(mid + 5, y + 85, 28, 6, light, 119, false);
            for r in (1..=9).rev() {
                c.oval(mid + 5, y + 67, 3 * r, 3 * r, light, 21, false);
            }
            for (offset, h) in [(-6, 25), (1, 40), (7, 18)] {
                for j in 0..h {
                    let w = 1 + (j * 5 / h).min((h - j) / 2);
                    let flame = mid + 6 + offset + ((j as f32 * 0.32).sin() * 2.) as i32;
                    c.rect(
                        (flame - w, y + 83 - h + j, w * 2, 1),
                        blend(0xf95922, 0xfff6a1, (j * 255 / h) as u32),
                    );
                }
            }
            for i in 0..21 {
                c.rect((mid - 7 + i * 29 % 24, y + 19 + i * 17 % 46, 1, 2), light);
            }
            for i in -3..=3 {
                c.oval(mid + 5 + i * 4, y + 84 + i % 2, 3, 2, night, 242, false);
            }
        }
        2 => {
            for (offset, h) in [(-27, 34), (27, 39), (-14, 49), (17, 54), (0, 68)] {
                let bottom = y + 84 - (offset as i32).abs() / 5;
                for j in 0..h {
                    let w = (j / 2).min((h - j) / 3);
                    let a = mid + offset + offset * (h - j) / 69;
                    let b = bottom - h + j;
                    c.rect(
                        (a - w, b, w + 1, 1),
                        blend(light, 0x338ede, (j * 230 / h) as u32),
                    );
                    c.rect(
                        (a, b, w + 1, 1),
                        blend(0x3790e0, night, (j * 215 / h) as u32),
                    );
                    c.rect((a - w, b, 1, 1), PAPER);
                    c.rect((a + w, b, 1, 1), light);
                }
            }
            spark(c, mid, y + 16, PAPER, 250);
            spark(c, mid - 22, y + 40, PAPER, 238);
        }
        3 => {
            for i in 0..6 {
                for j in 0..102 {
                    let u = mid - 56 + j + i * 3;
                    let v = y + 51 - i * 5 + (((j + i * 4) as f32 * 0.047).sin() * 10.) as i32;
                    c.shade((u, v - 3, 2, 7), light, 28);
                    c.shade((u, v, 1, 2), light, 217);
                    if i % 2 == 1 && j == 86 {
                        spark(c, u, v, PAPER, 235);
                    }
                }
            }
            for i in 0..18 {
                let u = mid - 47 + i * 37 % 100;
                let v = y + 17 + i * 43 % 53;
                c.line((u, v), (u + 4, v - 3), 0x377942);
                c.line((u, v), (u + 6, v - 2), light);
            }
        }
        4 => {
            let path = [
                (12, 3),
                (-11, 27),
                (3, 26),
                (-22, 49),
                (-4, 45),
                (-14, 63),
                (6, 58),
                (-3, 78),
                (14, 83),
                (5, 95),
            ];
            for w in path.windows(2) {
                for dx in -4_i32..=4 {
                    let p = |(u, v): (i32, i32)| (mid + u + dx, y + v);
                    c.line(
                        p(w[0]),
                        p(w[1]),
                        blend(PAPER, 0xf35c2d, dx.unsigned_abs() * 60),
                    );
                }
            }
            for sign in [-1, 1] {
                for i in 0..10 {
                    let u = mid + sign * (7 + i * 7);
                    let v = y + 70 - (37 * i % 24);
                    c.oval(u, v, 3 + i % 3, 5 + i % 4, night, 245, false);
                    c.line((u - sign * 3, v - 2), (u, v + 4), light);
                }
            }
            spark(c, mid - 4, y + 78, PAPER, 255);
        }
        _ => {
            for r in [37, 40] {
                c.oval(mid, y + 47, r, r, light, 154, true);
            }
            for i in 0..37 {
                let u = mid - 32 + (i * 23 % 64);
                let v = y + 23 + (i * 73 % 25) + (u - mid).abs() / 4;
                c.oval(u, v, 8 + i % 6, 7 + i % 5, light, 123, false);
                c.oval(u, v + 4, 10, 7, 0x243458, 171, false);
            }
            for i in -4..=4 {
                for j in -2..=2 {
                    c.line((mid + j, y + 64), (mid + i * 6 + j, y + 50), night);
                    c.line(
                        (mid + i * 6 + j, y + 50),
                        (mid + i * 8, y + 35 + (i * i) % 8),
                        night,
                    );
                    c.line((mid + j, y + 66), (mid + i * 6, y + 87), night);
                }
            }
            for (u, v) in [(-25, 36), (22, 39), (0, 18), (0, 62)] {
                spark(c, mid + u, y + v, PAPER, 255);
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn click(app: &mut App, x: i32, y: i32) {
        app.mouse(x, y);
        app.down(false);
        app.up();
    }

    #[test]
    fn hand_clicks_do_not_fall_through_to_selected_building() {
        let mut app = App::new();
        app.key(13);
        let mut c = Canvas::new();
        app.render(&mut c);
        click(&mut app, BOOK_BUTTON.0 + 35, BOOK_BUTTON.1 + 13);
        assert_eq!(app.cursor, Some(Grimoire));
        app.render(&mut c);
        let selected = app.selected.clone();
        let tick = app.game.tick;
        app.update(0.2);
        assert!(app.game.tick > tick);
        let (x, y, _, _) = redraw(1);
        click(&mut app, x + 30, y + 10);
        assert_eq!(app.game.players[4].book.hand, [0, 3, 2]);
        assert_eq!(app.game.players[4].book.mana, 5);
        click(&mut app, x + 30, y + 10);
        assert_eq!(app.game.players[4].book.hand, [0, 3, 2]);
        click(&mut app, x + 30, y - 100);
        assert_eq!(app.cursor, Some(Spell(1, 3)));
        app.down(true);
        assert_eq!(app.cursor, None);
        assert_eq!(app.selected, selected);
        assert!(app.selected().unwrap().queue.is_empty());
    }

    #[test]
    fn aim_cancel_no_targets_and_successful_heal() {
        let mut app = App::new();
        app.key(13);
        app.key(75);
        app.key(49);
        assert_eq!(app.cursor, Some(Spell(0, 0)));
        click(&mut app, 640, 310);
        assert_eq!(app.game.players[4].book.mana, 5);
        assert_eq!(app.cursor, Some(Spell(0, 0)));
        app.key(27);
        assert_eq!(app.page, Page::Play);
        assert_eq!(app.cursor, None);
        let (x, y) = app.cam;
        let villager = app.game.spawn(4, Worker, x, y) as usize;
        app.game.entities[villager].hp -= 10;
        app.key(75);
        app.key(50);
        click(&mut app, 640, 310);
        assert_eq!(app.cursor, None);
        assert_eq!(app.game.players[4].book.hand, [0, 3, 2]);
        assert_eq!(app.game.players[4].book.mana, 2);
        let unit = &app.game.entities[villager];
        assert_eq!(unit.hp, unit.max_hp);
        app.key(82);
        assert_eq!(app.cursor, None);
        app.key(75);
        app.key(50);
        assert_eq!(app.cursor, Some(Grimoire));
        app.key(27);
        assert_eq!(app.cursor, None);
    }

    #[test]
    fn visual_effect_requires_visible_center_and_expires() {
        let mut app = App::new();
        app.key(13);
        let mut c = Canvas::new();
        let (x, y) = app.cam;
        app.game.spawn(0, Rider, x, y);
        app.game.spell(0, 0, x, y).unwrap();
        let tile = y as usize * 80 + x as usize;
        app.seen[tile] = 1;
        let untouched = c.pixels.clone();
        app.spell_fx(&mut c);
        assert!(c.pixels == untouched);
        app.seen[tile] = 2;
        app.spell_fx(&mut c);
        assert!(c.pixels != untouched);
        c.pixels.clone_from(&untouched);
        app.game.tick += 14;
        app.spell_fx(&mut c);
        assert!(c.pixels == untouched);
    }

    #[test]
    fn other_clans_have_no_hand() {
        let mut app = App::new();
        app.key(49);
        app.key(13);
        app.key(75);
        assert_eq!(app.cursor, None);
        app.key(82);
        assert_eq!(app.cursor, Some(Power));
    }
}
