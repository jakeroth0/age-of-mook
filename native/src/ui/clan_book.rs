// A match-local record. Opening the book never issues a command or spends
// resources. A setup preview hides the scores from any previous battle.
use super::*;
use crate::deeds::STORIES;

#[derive(Default)]
pub(super) struct Book {
    shown: u8,
    latest: usize,
    until: f32,
}

fn wrap(text: &str, size: i32, width: i32) -> Vec<String> {
    let mut lines = Vec::new();
    let mut line = String::new();
    for word in text.split_whitespace() {
        if !line.is_empty() {
            if Canvas::width(&format!("{line} {word}"), size, 0) > width {
                lines.push(std::mem::take(&mut line));
            } else {
                line.push(' ');
            }
        }
        line.push_str(word);
    }
    if !line.is_empty() {
        lines.push(line);
    }
    lines
}

fn seal(c: &mut Canvas, x: i32, y: i32, index: usize, earned: bool) {
    let edge = if earned { GOLD } else { BORDER };
    for d in -20i32..=20 {
        let radius = 20 - d.abs();
        c.rect((x - radius, y + d, 2 * radius + 1, 1), edge);
        if radius >= 2 {
            c.rect(
                (x - radius + 2, y + d, 2 * radius - 3, 1),
                if earned { 0x554125 } else { INK },
            );
        }
    }
    if earned {
        for i in -1..=1 {
            c.line((x - 8, y + i), (x - 3, y + 5 + i), GOLD);
            c.line((x - 3, y + 5 + i), (x + 8, y - 6 + i), GOLD);
        }
    } else {
        c.center(x, y + 5, &(index + 1).to_string(), 15, SOFT, 1);
    }
}

impl App {
    pub(super) fn deed_chip(&mut self, c: &mut Canvas) {
        let earned = self.game.players[self.me].deeds;
        let rect = DEED_BUTTON;
        if self.page == Page::Play {
            let fresh = earned & !self.book.shown;
            if fresh != 0 {
                self.book.shown = earned;
                self.book.latest = fresh.trailing_zeros() as usize;
                self.book.until = self.elapsed + 4.8;
            }
        }
        let new = self.book.until > self.elapsed && self.page == Page::Play;
        let over = inside(rect, self.pos);
        let accent = if new || earned == 7 { GOLD } else { SOFT };
        c.shade(rect, MIDNIGHT, 230);
        c.border(rect, if over { PAPER } else { PATINA });
        c.center(rect.0 + 12, rect.1 + 18, "L", 14, GOLD, 1);
        c.rect((rect.0 + 24, rect.1 + 5, 1, 16), PATINA);
        c.text(
            rect.0 + 30,
            rect.1 + 18,
            &format!("Deeds  {}/3", earned.count_ones()),
            14,
            accent,
            1,
        );
        self.controls.push((rect, Deeds));
        if over {
            self.hint = "Open your clan's story and three optional deeds   /   L".into();
        }
        if !new || self.drag.is_some() {
            return;
        }
        let goal = &STORIES[self.me].goals[self.book.latest];
        let lines = wrap(goal.quote, 14, 288);
        let card = (689, 49, 316, 38 + 19 * lines.len() as i32);
        // This card never intercepts orders. Get it out of the way if a
        // player is pointing at a unit or a building underneath it.
        if inside(card, self.pos) {
            return;
        }
        c.shade(card, INK, 238);
        c.border(card, BRASS);
        c.rect((689, 49, 3, card.3), GOLD);
        c.text(703, 72, goal.title, fit(goal.title, 17, 286, 1), GOLD, 1);
        for (i, s) in lines.iter().enumerate() {
            c.text(703, 93 + i as i32 * 19, s, 14, PAPER, 0);
        }
    }

    pub(super) fn draw_book(&mut self, c: &mut Canvas) {
        let me = self.me;
        let preview = self.back == Page::Home;
        let earned = if preview {
            0
        } else {
            self.game.players[me].deeds
        };
        if !preview {
            self.book.shown = earned;
            self.book.until = 0.;
        }
        let story = &STORIES[me];
        let dye = c.player_color(me);
        panel(c, (118, 56, 1044, 608), 0x1a3042, MIDNIGHT);
        c.border((118, 56, 1044, 608), GOLD);
        c.border((124, 62, 1032, 596), PATINA);

        let (x, y, w, h) = (151, 89, 262, 354);
        c.blit(1000 + me, (x, y, w, h), false, 256);
        for d in 0..124 {
            c.shade((x, y + h - 124 + d, w, 1), INK, ((d * 242) / 123) as u32);
        }
        c.border((x, y, w, h), BRASS);
        c.rect((x, y + h, w, 4), dye);
        c.center(282, 401, NAMES[me], fit(NAMES[me], 29, 241, 2), PAPER, 2);
        c.center(282, 426, heraldry::TRAIT[me], 16, GOLD, 1);
        heraldry::crest(c, me, 282, 502, 79, dye);
        c.center(282, 572, POWER[me], fit(POWER[me], 21, 250, 2), GOLD, 2);
        let motto = heraldry::FLAVOR[me];
        c.center(282, 603, motto, fit(motto, 16, 252, 0), SOFT, 0);

        c.text(451, 106, "CLAN DEEDS", 15, GOLD, 1);
        let count = if preview {
            "PREVIEW".to_owned()
        } else {
            format!("{} / 3 EARNED", earned.count_ones())
        };
        c.text(
            1126 - Canvas::width(&count, 15, 1),
            106,
            &count,
            15,
            GOLD,
            1,
        );
        c.text(
            450,
            153,
            story.title,
            fit(story.title, 34, 672, 2),
            PAPER,
            2,
        );
        for (i, s) in wrap(story.bio, 17, 669).iter().enumerate() {
            c.text(452, 182 + i as i32 * 23, s, 17, 0xd4dfe3, 0);
        }
        for (i, goal) in story.goals.iter().enumerate() {
            let top = 250 + (i as i32) * 111;
            let done = earned & (1 << i) != 0;
            c.rect((450, top, 676, 100), if done { 0x213635 } else { 0x0c1b28 });
            c.border((450, top, 676, 100), if done { 0xa89361 } else { 0x324555 });
            seal(c, 484, top + 50, i, done);
            c.text(
                522,
                top + 29,
                goal.title,
                fit(goal.title, 21, 582, 1),
                if done { GOLD } else { PAPER },
                1,
            );
            c.text(
                522,
                top + 55,
                goal.task,
                fit(goal.task, 16, 582, 0),
                PAPER,
                0,
            );
            let message = if done {
                format!("\"{}\"", goal.quote)
            } else {
                "Complete this deed to reveal the story.".into()
            };
            c.text(
                522,
                top + 81,
                &message,
                fit(&message, 15, 582, if done { 1 } else { 0 }),
                if done { SEA } else { SOFT },
                if done { 1 } else { 0 },
            );
        }
        c.text(
            451,
            619,
            "Optional each match. Complete in any order.",
            16,
            SOFT,
            0,
        );
        self.button(c, (944, 592, 182, 42), Back, "Esc   Back", 1);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn stories_fit_at_game_resolution() {
        for clan in &STORIES {
            assert!(wrap(clan.bio, 17, 669).len() <= 3, "{}", clan.title);
            for goal in &clan.goals {
                assert!(fit(goal.task, 16, 582, 0) >= 14, "{}", goal.task);
                assert!(
                    fit(&format!("\"{}\"", goal.quote), 15, 582, 1) >= 13,
                    "{}",
                    goal.quote
                );
            }
        }
    }
    #[test]
    fn journal_is_local_and_rematches_clear_all_deeds() {
        let mut a = App::new();
        let mut c = Canvas::new();
        for p in 0..NAMES.len() {
            a.key(49 + p);
            a.key(76);
            assert_eq!(a.page, Page::Journal);
            a.render(&mut c);
            a.key(27);
            assert_eq!(a.page, Page::Home);
        }
        a.key(13);
        let tick = a.game.tick;
        a.game.players[a.me].deeds = 7;
        a.render(&mut c);
        a.mouse(DEED_BUTTON.0 + 44, DEED_BUTTON.1 + 13);
        a.down(false);
        a.up();
        assert_eq!(a.page, Page::Journal);
        a.update(1.);
        assert_eq!(a.game.tick, tick);
        a.render(&mut c);
        assert_eq!(a.book.shown, 7);
        a.key(76);
        assert_eq!(a.page, Page::Play);
        for original in [Page::Pause, Page::Result] {
            a.page = original;
            a.key(76);
            a.render(&mut c);
            a.key(27);
            assert_eq!(a.page, original);
        }
        a.start();
        assert_eq!(a.book.shown, 0);
        assert!(a.game.players.iter().all(|p| p.deeds == 0));
    }
}
