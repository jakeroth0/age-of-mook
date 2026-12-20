//! Battle controls use the same rectangles for paint, previews and input.
//! The camera can see and issue orders between the three floating panels.
use super::*;

pub(super) const TOP: i32 = 42;
pub(super) const MAP: Rect = (13, 598, 144, 108);
pub(super) const FRAME: Rect = (8, 593, 154, 118);
pub(super) const DOCK_Y: i32 = 613;
pub(super) const SUMMARY: Rect = (173, DOCK_Y, 216, 98);
pub(super) const BOOK_BUTTON: Rect = (1079, 609, 193, 39);
pub(super) const DEED_BUTTON: Rect = (212, 49, 114, 26);

pub(super) fn map_point(x: f32, y: f32) -> (i32, i32) {
    let (l, t, w, h) = MAP;
    (
        l + ((x * w as f32 / 80.) as i32).clamp(0, w - 1),
        t + ((y * h as f32 / 80.) as i32).clamp(0, h - 1),
    )
}
pub(super) fn map_tile((x, y): (i32, i32)) -> (f32, f32) {
    let (l, t, w, h) = MAP;
    (
        (x - l) as f32 * 80. / w as f32,
        (y - t) as f32 * 80. / h as f32,
    )
}

impl App {
    pub(super) fn actions_for_dock(&self) -> Vec<Action> {
        if self.cursor == Some(Grimoire)
            || self.game.players[self.me].dead
            || self.selected().is_none()
        {
            return Vec::new();
        }
        let mut actions = self.context();
        // These three shortcuts have a fixed home at bottom right. Keep their
        // original number keys available without painting duplicate controls.
        actions.retain(|a| !matches!(a, Workers | Army | Focus));
        actions
    }
    pub(super) fn command_rect(&self, i: usize) -> Rect {
        // Keep train buttons in place as Cancel appears/disappears.
        let pitch = if self.selected().is_some_and(|e| e.kind == Worker) {
            84
        } else {
            111
        };
        (395 + pitch * i as i32, DOCK_Y, pitch - 4, 98)
    }
    pub(super) fn field_at(&self, pos: (i32, i32)) -> bool {
        if !inside((0, TOP, W, H - TOP), pos) || inside(FRAME, pos) {
            return false;
        }
        let alive = !self.game.players[self.me].dead;
        if self.game.objectives && pos.0 >= W - 264 && inside(self.objective_rect(), pos) {
            return false;
        }
        if !alive {
            return true;
        }
        if self.cursor.is_none() && (self.activity_at(pos) || inside(DEED_BUTTON, pos)) {
            return false;
        }
        if pos.1 >= BOOK_BUTTON.1
            && pos.0 >= BOOK_BUTTON.0
            && (self.quick_buttons().iter().any(|(r, _, _)| inside(*r, pos))
                || inside(self.power_rect(), pos)
                || self.me == 4 && inside(BOOK_BUTTON, pos))
        {
            return false;
        }
        if self.cursor == Some(Grimoire) {
            return false;
        }
        if pos.1 >= DOCK_Y && self.selected().is_some() {
            return !inside(SUMMARY, pos)
                && !self
                    .actions_for_dock()
                    .iter()
                    .enumerate()
                    .any(|(i, _)| inside(self.command_rect(i), pos));
        }
        true
    }
    pub(super) fn objective_rect(&self) -> Rect {
        (
            W - 264,
            49,
            252,
            30 + 31 * self.game.countdowns().len() as i32,
        )
    }
    pub(super) fn power_rect(&self) -> Rect {
        (
            1079,
            if self.me == 4 { 652 } else { 640 },
            193,
            if self.me == 4 { 28 } else { 40 },
        )
    }
    fn quick_buttons(&self) -> [(Rect, Action, &'static str); 3] {
        [
            ((1079, 684, 61, 27), Workers, "V  Eco"),
            ((1143, 684, 63, 27), Army, "F  Army"),
            ((1209, 684, 63, 27), Focus, "H  Base"),
        ]
    }
    pub(super) fn quick_bar(&mut self, c: &mut Canvas) {
        if self.game.players[self.me].dead {
            return;
        }
        if self.me == 4 {
            self.magic_bar(c);
        } else {
            let wait = self.game.players[self.me].cooldown;
            let name = POWER[self.me];
            let r = self.power_rect();
            let text = if wait == 0 {
                format!("R    {name}")
            } else {
                format!("R    {name}   {}s", wait.div_ceil(10))
            };
            self.button(c, r, Power, &text, if wait == 0 { 2 } else { 0 });
            if wait > 0 {
                let max = [520, 450, 550, 480, 500, 500, 480][self.me];
                c.rect(
                    (
                        r.0 + 2,
                        r.1 + r.3 - 4,
                        (r.2 - 4) * (max - wait as i32).max(0) / max,
                        2,
                    ),
                    GOLD,
                );
            }
        }
        for (r, a, label) in self.quick_buttons() {
            self.button(c, r, a, label, 0);
            if inside(r, self.pos) {
                self.hint = match a {
                    Workers => "Select all villagers   /   V",
                    Army => "Select your army   /   F",
                    _ => "Focus your Town Center   /   H",
                }
                .into();
            }
        }
    }

    pub(super) fn resource_bar(&mut self, c: &mut Canvas) {
        let me = self.me;
        let p = &self.game.players[me];
        panel(c, (0, 0, W, TOP), 0x192b3b, 0x0a151e);
        c.rect((0, TOP - 1, W, 1), PATINA);
        c.blit(1060 + me, (11, 4, 25, 33), false, 256);
        c.border((10, 3, 27, 35), BRASS);
        c.rect((11, 34, 25, 3), c.player_color(me));
        c.text(45, 19, NAMES[me], fit(NAMES[me], 16, 115, 2), PAPER, 2);
        c.text(
            45,
            34,
            &format!("AGE {}   /   T{}", AGES[p.age as usize - 1], p.team + 1),
            12,
            GOLD,
            1,
        );
        let cols = [162, 314, 420, 534, 637, 755, 838];
        for x in cols {
            c.rect((x, 7, 1, 27), 0x364855);
        }
        for (i, (id, name, value)) in [
            (1020 + me, FOODS[me], p.food.to_string()),
            (910, "Wood", p.wood.to_string()),
            (1030 + me, MONEY[me], p.gold.to_string()),
            (sprite(me, Stone), "Stone", p.stone.to_string()),
            (
                sprite(me, House),
                "Population",
                format!("{}/{}", p.pop, p.cap),
            ),
            (972, "Relics", p.relics.to_string()),
        ]
        .iter()
        .enumerate()
        {
            let x = cols[i];
            let width = cols[i + 1] - x;
            specimen(c, *id, (x + 7, 6, 29, 29));
            c.text(x + 41, 15, name, fit(name, 12, width - 44, 0), SOFT, 0);
            let tint = if i == 4 && p.pop >= p.cap { RED } else { PAPER };
            c.text(x + 41, 34, value, fit(value, 17, width - 44, 1), tint, 1);
        }
        let now = self.game.tick / 10;
        let clock = format!("{:02}:{:02}", now / 60, now % 60);
        c.center(877, 27, &clock, fit(&clock, 17, 68, 1), GOLD, 1);
        self.button(c, (916, 6, 47, 29), Speed, &format!("{}x", self.rate), 0);
        self.button(c, (969, 6, 108, 29), Tree, "T  Tech tree", 1);
        self.button(
            c,
            (1083, 6, 100, 29),
            Dev,
            "Dev Mode",
            u8::from(self.tuning != [100; 8] || self.game.units != [[100; 5]; 8]),
        );
        self.button(c, (1189, 6, 81, 29), Pause, "Pause", 0);
    }
}

pub(super) fn dock_frame(c: &mut Canvas, r: Rect) {
    let (x, y, w, h) = r;
    c.shade((x - 2, y + 2, w + 4, h + 2), INK, 105);
    panel(c, r, 0x1c3040, MIDNIGHT);
    c.border(r, PATINA);
    c.rect((x + 1, y + 1, w - 2, 1), 0x4b4a41);
}

// Non-unit commands have distinct silhouettes so a player can pick them at
// a glance after learning the keys.
pub(super) fn command_mark(c: &mut Canvas, a: Action, x: i32, y: i32, tint: u32) {
    let metal = if a == Cancel { RED } else { tint };
    match a {
        Stop => {
            c.rect((x - 10, y - 10, 21, 21), metal);
            c.border((x - 8, y - 8, 17, 17), INK);
        }
        Attack => {
            for side in [-1, 1] {
                for j in -2..=2 {
                    c.line(
                        (x - side * 8 + j, y + 8),
                        (x + side * 13 + j, y - 13),
                        if j >= 0 { PAPER } else { SOFT },
                    );
                    c.line(
                        (x - side * 13 + j, y + 13),
                        (x - side * 8 + j, y + 8),
                        BRASS,
                    );
                }
                c.line((x - side * 12, y + 3), (x - side * 3, y + 12), GOLD);
            }
        }
        Age => {
            for offset in [-5, 5] {
                for w in -2..=2 {
                    c.line((x - 13, y + offset + 3 + w), (x, y + offset - 5 + w), metal);
                    c.line((x + 13, y + offset + 3 + w), (x, y + offset - 5 + w), metal);
                }
            }
        }
        Cancel => {
            for side in [-1, 1] {
                for j in -2..=2 {
                    c.line(
                        (x - 11 + j, y + side * 11),
                        (x + 11 + j, y - side * 11),
                        metal,
                    );
                }
            }
        }
        Unload | BuildTab(0) => {
            let dir = if a == Unload { 1 } else { -1 };
            c.rect((x - 12, y - 2, 25, 5), metal);
            for j in -2..=2 {
                c.line((x + dir * 12, y + j), (x + dir * 3, y + j - 9), metal);
                c.line((x + dir * 12, y + j), (x + dir * 3, y + j + 9), metal);
            }
        }
        Tools => {
            for j in -2..=2 {
                c.line((x - 11 + j, y + 13), (x + 7 + j, y - 8), GOLD);
            }
            for j in -4..=4 {
                c.line((x - 4 + j, y - 14), (x + 13 + j, y), PAPER);
            }
        }
        _ => {}
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn exposed_field_accepts_orders_beside_context_and_after_deselection() {
        let mut app = App::new();
        app.start();
        app.cam = (40., 40.);
        let i = app.game.spawn(app.me, Rider, 40., 40.);
        app.selected = vec![i as u32];
        assert_eq!(app.actions_for_dock(), [Attack, Stop]);
        assert!(!app.field_at((238, 655)));
        assert!(!app.field_at((429, 656)));
        assert!(app.field_at((800, 656)));
        app.mouse(800, 656);
        let at = app.unproject(app.pos);
        app.down(true);
        assert_eq!(app.mark.map(|(x, y, _, _)| (x, y)), Some(at));
        app.selected.clear();
        assert!(app.actions_for_dock().is_empty());
        assert!(app.field_at((238, 655)));
        assert!(app.field_at((429, 656)));
        assert!(app.field_at((638, H - 1)));
        assert!(app.field_at((640, TOP)));
        assert!(!app.field_at((640, TOP - 1)));
        assert!(!app.field_at((1188, 668)));
        app.mouse(429, 656);
        app.down(false);
        assert_eq!(app.drag, Some(app.pos));
    }

    #[test]
    fn minimap_uses_one_transform_for_camera_and_markers() {
        let mut app = App::new();
        app.start();
        for pt in [(0., 0.), (40., 40.), (79.9, 79.9), (52.75, 13.5)] {
            let pos = map_point(pt.0, pt.1);
            assert!(inside(MAP, pos));
            assert!(!app.field_at(pos));
            app.mouse(pos.0, pos.1);
            app.down(false);
            assert!((pt.0 - app.cam.0).abs() < 1.);
            assert!((pt.1 - app.cam.1).abs() < 1.);
        }
    }

    #[test]
    fn production_buttons_stay_put_and_queue_slots_open_the_drawer() {
        let mut app = App::new();
        app.start();
        let first = app.command_rect(0);
        app.key(49);
        assert_eq!(app.command_rect(0), first);
        assert_eq!(app.actions_for_dock().last(), Some(&Cancel));
        let mut c = Canvas::new();
        app.render(&mut c);
        app.mouse(196, 692);
        app.down(false);
        app.render(&mut c);
        assert!(app.activity_at((90, 129)));
        app.key(27);
        app.key(86);
        assert_eq!(app.actions_for_dock().len(), 8);
        for i in 0..8 {
            let (x, y, w, h) = app.command_rect(i);
            assert!(x + w < BOOK_BUTTON.0 && y + h < H);
            assert!(!app.field_at((x + w / 2, y + h / 2)));
        }
        let id = app.game.spawn(app.me, Stable, 33., 33.);
        app.selected = vec![id as u32];
        assert_eq!(app.actions_for_dock(), [Train(Rider), Research(Stable)]);
    }
}
