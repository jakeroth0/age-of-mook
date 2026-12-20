// Live skirmish controls. These inspect friendly entities only and never issue
// orders. Production and idle counts come directly from the running simulation.
use super::*;
use crate::paths::{PATHS, RESEARCH};

const IDLE: Rect = (12, 49, 88, 26);
const QUEUE: Rect = (104, 49, 104, 26);
const ALERT: Rect = (330, 49, 246, 26);
const PAGE_ROWS: usize = 8;
const LINGER: f32 = 8.0;
const MERGE_RANGE: f32 = 7.0;

#[derive(Clone, Copy)]
enum Control {
    Idle,
    Queue,
    Page(usize),
    Producer(u32),
    Raid((f32, f32)),
    Frame,
}

#[derive(Clone, Copy)]
struct Raid {
    at: (f32, f32),
    target: &'static str,
    priority: u8,
    last_hit: f32,
    priority_until: f32,
}

#[derive(Default)]
pub(super) struct Activity {
    // Store the actual building IDs on the rendered rows. A finished job
    // between paint and click must not shift a click to a different producer.
    controls: Vec<(Rect, Control)>,
    page: Option<usize>,
    before: Vec<(u32, i32)>,
    raids: Vec<Raid>,
    clock: f32,
    next_sound: f32,
}

impl Activity {
    fn hit(&mut self, e: &Entity, resource: Option<Kind>) {
        let (target, priority) = match e.kind {
            Keep | Monument => (label(e.kind), 4),
            Worker => (
                match resource {
                    Some(Gold) => "Gold miners",
                    Some(Stone) => "Stone miners",
                    Some(Farm) => "Farmers",
                    Some(Wood) => "Woodcutters",
                    _ => "Villagers",
                },
                3,
            ),
            Trader => ("Traders", 3),
            Monk => ("Monks", 3),
            kind if kind.structure() => (label(kind), 2),
            _ => ("Army", 1),
        };
        let mut hit = Raid {
            at: (e.x, e.y),
            target,
            priority,
            last_hit: self.clock,
            priority_until: self.clock + 2.,
        };
        if let Some(i) = self
            .raids
            .iter()
            .rposition(|r| e.dist2(r.at.0, r.at.1) <= MERGE_RANGE * MERGE_RANGE)
        {
            let old = self.raids.remove(i);
            // Keep the most vulnerable target named in a mixed engagement.
            if old.priority > hit.priority && self.clock < old.priority_until {
                hit.target = old.target;
                hit.priority = old.priority;
                hit.priority_until = old.priority_until;
                hit.at = old.at;
            }
        }
        if self.raids.len() == 5 {
            self.raids.remove(0);
        }
        self.raids.push(hit);
    }

    fn pulse(&self, c: &mut Canvas) {
        // Clip the pulse to the map, including attacks at the world edges.
        for r in &self.raids {
            let (x, y) = map_point(r.at.0, r.at.1);
            let (l, t, w, h) = MAP;
            let radius = 5 + (self.clock.fract() * 8.) as i32;
            for py in (y - radius).max(t)..=(y + radius).min(t + h - 1) {
                for px in (x - radius).max(l)..=(x + radius).min(l + w - 1) {
                    let d = (px - x).pow(2) + (py - y).pow(2);
                    if d <= 9 || ((radius - 2).pow(2)..=radius.pow(2)).contains(&d) {
                        c.rect((px, py, 1, 1), if d <= 2 { PAPER } else { 0xff5740 });
                    }
                }
            }
        }
    }
}

fn chip(c: &mut Canvas, r: Rect, over: bool, key: &str, text: &str, accent: u32) {
    let (x, y, w, _) = r;
    c.shade(r, if over { SLATE } else { MIDNIGHT }, 230);
    c.border(r, if over { PAPER } else { PATINA });
    c.rect((x + 24, y + 5, 1, 16), PATINA);
    c.center(x + 12, y + 18, key, 14, GOLD, 1);
    c.text(x + 31, y + 18, text, fit(text, 14, w - 35, 1), accent, 1);
}

// One row per queued item. The second and later jobs in a building remain
// marked as waiting even when a different production building is active.
struct Product {
    source: u32,
    site: Kind,
    name: &'static str,
    progress: u32,
    state: Option<&'static str>,
}
impl App {
    pub(super) fn activity_before_step(&mut self) {
        let before = &mut self.activity.before;
        before.clear();
        before.extend(
            self.game
                .entities
                .iter()
                .filter(|e| e.p == self.me && e.hp > 0 && !e.sheltered)
                .map(|e| (e.id, e.hp)),
        );
    }

    pub(super) fn activity_after_step(&mut self) {
        // Ignore manual health tuning, pauses and menu time. Comparing HP on
        // either side of a tick also catches lethal hits and splash damage.
        let a = &mut self.activity;
        a.clock += 0.1 / self.rate;
        a.raids.retain(|r| a.clock - r.last_hit < LINGER);
        if self.game.players[self.me].dead {
            a.raids.clear();
            return;
        }
        for i in 0..a.before.len() {
            let (id, hp) = a.before[i];
            let e = &self.game.entities[id as usize];
            if e.hp < hp {
                let resource = e
                    .gather_target()
                    .map(|n| self.game.entities[n as usize].kind);
                a.hit(e, resource);
                if a.clock >= a.next_sound {
                    self.sound.cue(1);
                    a.next_sound = a.clock + 5.;
                }
            }
        }
    }

    fn producers(&self) -> impl Iterator<Item = &Entity> {
        self.game.entities.iter().filter(move |e| {
            e.p == self.me
                && e.hp > 0
                && e.progress >= 1.
                && (e.kind == School || !e.queue.is_empty())
        })
    }

    fn product(&self, e: &Entity, slot: usize) -> Product {
        let p = &self.game.players[e.p];
        let (name, left, total, state) = if e.kind == School {
            let state = if e.paused {
                Some("Paused")
            } else if p.pop + p.reserved >= p.cap {
                Some("Pop full")
            } else {
                None
            };
            (
                self.unit_label(e.p, e.auto),
                e.auto_left,
                e.auto.school_ticks(),
                state,
            )
        } else {
            let j = &e.queue[slot];
            let name = if let Some(i) = j.tech {
                RESEARCH[i].name
            } else if let Some(side) = j.choice {
                PATHS[e.p][p.age as usize - 1][side].name
            } else if let Some(v) = j.variant {
                v.name()
            } else if !j.kind.unit() {
                "Improved tools"
            } else {
                self.unit_label(e.p, j.kind)
            };
            let state = if slot > 0 {
                Some("Waiting")
            } else if j.kind.unit() && j.left == 0 && p.pop >= p.cap {
                Some("Pop full")
            } else {
                None
            };
            (name, j.left, j.total, state)
        };
        Product {
            source: e.id,
            site: e.kind,
            name,
            progress: 100 * total.saturating_sub(left) / total.max(1),
            state,
        }
    }

    // Use the same source and blocked-state checks in the selection and the
    // global production list. Each building has exactly six train queue slots.
    pub(super) fn production_strip(&self, c: &mut Canvas, e: &Entity) {
        let product = self.product(e, 0);
        let school = e.kind == School;
        let left = if school { e.auto_left } else { e.queue[0].left };
        let time = product
            .state
            .map_or_else(|| format!("{}s", left.div_ceil(10)), str::to_owned);
        let status = format!("{}   {time}", product.name);
        c.text(184, 680, &status, fit(&status, 14, 194, 1), PAPER, 1);
        for i in 0..if school { 1 } else { 6 } {
            let x = 184 + 24 * i as i32;
            let r = (x, 685, 22, 21);
            c.rect(r, INK);
            c.border(r, if i == 0 { GOLD } else { BORDER });
            let icon = if school {
                sprite(e.p, e.auto)
            } else if let Some(j) = e.queue.get(i) {
                if let Some(v) = j.variant {
                    specialist_sprite(e.p, v)
                } else if j.choice.is_some() {
                    sprite(e.p, Keep)
                } else if !j.kind.unit() {
                    sprite(e.p, e.kind)
                } else if j.kind == Siege && e.p == 0 && self.game.players[e.p].age < 3 {
                    900
                } else {
                    sprite(e.p, j.kind)
                }
            } else {
                continue;
            };
            specimen(c, icon, (x + 2, 687, 18, 17));
        }
        let start = if school { 214 } else { 333 };
        let color = if product.state.is_some() { RED } else { SEA };
        c.center(
            (378 + start) / 2,
            697,
            &format!("{}%", product.progress),
            12,
            color,
            1,
        );
        c.rect((start, 701, 378 - start, 4), BORDER);
        c.rect(
            (start, 701, (378 - start) * product.progress as i32 / 100, 4),
            color,
        );
    }

    fn idle_workers(&self) -> impl Iterator<Item = &Entity> {
        self.game
            .entities
            .iter()
            .filter(move |e| e.p == self.me && e.idle_worker())
    }

    fn center_on(&mut self, id: u32) {
        if let Some(e) = self
            .game
            .entities
            .get(id as usize)
            .filter(|e| e.p == self.me && e.hp > 0 && !e.sheltered)
        {
            self.selected = vec![id];
            self.cam = (e.x, e.y);
            self.build_tab = 0;
            self.until = 0.;
            self.voice(0);
        }
    }

    fn use_activity(&mut self, control: Control) {
        self.activity.controls.clear();
        self.controls.clear();
        self.drag = None;
        self.cursor = None;
        let page = self.activity.page.take();
        match control {
            Control::Idle => {
                let current = self
                    .selected()
                    .filter(|e| self.selected.len() == 1 && e.kind == Worker)
                    .map(|e| e.id);
                let next = self
                    .idle_workers()
                    .find(|e| current.is_none_or(|n| e.id > n))
                    .or_else(|| self.idle_workers().next())
                    .map(|e| e.id);
                if let Some(id) = next {
                    self.center_on(id);
                } else {
                    self.note("All villagers are busy.");
                }
            }
            Control::Raid(at) => {
                self.cam = at;
                self.mark = Some((at.0, at.1, self.elapsed, RED));
                self.until = 0.;
            }
            Control::Producer(id) => self.center_on(id),
            Control::Queue if page.is_none() => self.activity.page = Some(0),
            Control::Page(index) => self.activity.page = Some(index),
            _ => {}
        }
    }

    pub(super) fn activity_key(&mut self, key: usize) -> bool {
        match key {
            190 | 110 => self.use_activity(Control::Idle),
            81 => self.use_activity(Control::Queue),
            27 if self.activity.page.is_some() => self.use_activity(Control::Queue),
            74 => {
                if let Some(r) = self.activity.raids.last() {
                    self.use_activity(Control::Raid(r.at));
                } else {
                    self.note("No recent attacks.");
                }
            }
            _ => return false,
        }
        true
    }

    pub(super) fn activity_at(&self, pos: (i32, i32)) -> bool {
        self.activity.controls.iter().any(|(r, _)| inside(*r, pos))
    }

    pub(super) fn activity_click(&mut self, right: bool) -> bool {
        if self.cursor.is_some() {
            return false;
        }
        let hit = self
            .activity
            .controls
            .iter()
            .rev()
            .find(|(r, _)| inside(*r, self.pos))
            .copied();
        if let Some((_, control)) = hit {
            if !right && !matches!(control, Control::Frame) {
                self.use_activity(control);
            }
            return true;
        }
        self.activity.page = None;
        self.activity.controls.clear();
        false
    }

    fn queue_drawer(&mut self, c: &mut Canvas, total: usize, page: usize) {
        let pages = total.div_ceil(PAGE_ROWS).max(1);
        let page = page.min(pages - 1);
        self.activity.page = Some(page);
        let rows: Vec<_> = self
            .producers()
            .flat_map(|e| (0..e.queue.len().max(1)).map(move |slot| (e, slot)))
            .skip(page * PAGE_ROWS)
            .take(PAGE_ROWS)
            .map(|(e, slot)| self.product(e, slot))
            .collect();
        let panel_box = (12, 80, 374, 42 + rows.len().max(1) as i32 * 40);
        c.shade(panel_box, MIDNIGHT, 244);
        c.border(panel_box, PATINA);
        self.activity.controls.push((panel_box, Control::Frame));
        c.text(24, 103, "PRODUCTION", 14, GOLD, 1);
        if pages > 1 {
            c.center(301, 103, &format!("{} / {pages}", page + 1), 13, PAPER, 1);
            for (x, dir, to) in [
                (229, "<", page.saturating_sub(1)),
                (345, ">", (page + 1).min(pages - 1)),
            ] {
                let r = (x, 86, 30, 22);
                tab(c, r, inside(r, self.pos), false, false);
                c.center(
                    x + 15,
                    102,
                    dir,
                    15,
                    if to == page { BORDER } else { PAPER },
                    1,
                );
                self.activity.controls.push((r, Control::Page(to)))
            }
        } else {
            c.text(232, 103, "Click a row to focus", 13, SOFT, 0);
        }
        if rows.is_empty() {
            c.text(24, 135, "No training or research in progress.", 15, SOFT, 0);
        }
        for (i, row) in rows.iter().enumerate() {
            let y = 114 + 40 * i as i32;
            let rect = (18, y, 362, 38);
            let over = inside(rect, self.pos);
            c.rect(rect, if over { 0x354c60 } else { PANEL });
            specimen(c, sprite(self.me, row.site), (22, y + 2, 34, 31));
            c.text(64, y + 17, row.name, fit(row.name, 15, 224, 1), PAPER, 1);
            c.text(64, y + 32, label(row.site), 12, SOFT, 0);
            if let Some(state) = row.state {
                c.center(
                    333,
                    y + 24,
                    state,
                    14,
                    if state == "Waiting" { SOFT } else { GOLD },
                    1,
                );
            } else {
                c.center(333, y + 17, &format!("{}%", row.progress), 14, SEA, 1);
                c.rect((300, y + 25, 66, 4), INK);
                c.rect((300, y + 25, (66 * row.progress / 100) as i32, 4), SEA);
            }
            self.activity
                .controls
                .push((rect, Control::Producer(row.source)));
        }
    }

    pub(super) fn activity_hud(&mut self, c: &mut Canvas) {
        self.activity.controls.clear();
        if self.page != Page::Play || self.game.players[self.me].dead {
            return;
        }
        self.activity.pulse(c);
        if self.cursor.is_some() {
            self.activity.page = None;
            return;
        }
        self.deed_chip(c);
        if self.selected().is_some_and(|e| {
            e.p == self.me && e.progress >= 1. && (e.kind == School || !e.queue.is_empty())
        }) {
            self.activity
                .controls
                .push(((178, 666, 206, 42), Control::Queue));
        }
        let idle = self.idle_workers().count();
        let total = self
            .producers()
            .map(|e| e.queue.len().max(1))
            .sum::<usize>();
        chip(
            c,
            IDLE,
            inside(IDLE, self.pos),
            ".",
            &format!("Idle  {idle}"),
            if idle > 0 { GOLD } else { SOFT },
        );
        chip(
            c,
            QUEUE,
            inside(QUEUE, self.pos),
            "Q",
            &format!("Queue  {total}"),
            if self.activity.page.is_some() {
                GOLD
            } else {
                PAPER
            },
        );
        self.activity
            .controls
            .extend([(IDLE, Control::Idle), (QUEUE, Control::Queue)]);
        if let Some(r) = self.activity.raids.last() {
            chip(
                c,
                ALERT,
                inside(ALERT, self.pos),
                "J",
                &format!("{} under attack", r.target),
                RED,
            );
            self.activity.controls.push((ALERT, Control::Raid(r.at)));
        }
        if let Some(page) = self.activity.page {
            self.queue_drawer(c, total, page);
        }
        if let Some((_, ctrl)) = self
            .activity
            .controls
            .iter()
            .rev()
            .find(|(r, _)| inside(*r, self.pos))
        {
            self.hint = match ctrl {
                Control::Idle => "Select the next idle villager   /   Period",
                Control::Queue => "Show or hide all training and research   /   Q",
                Control::Raid(_) => "Jump to the latest attack   /   J",
                Control::Producer(_) => "Select this building and center the camera",
                _ => "Click a row to focus   /   Esc to close",
            }
            .into();
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn play() -> App {
        let mut app = App::new();
        app.me = 0;
        app.mode = 3;
        app.start();
        app.until = 0.;
        app
    }
    fn click(app: &mut App, c: &mut Canvas, x: i32, y: i32) {
        app.mouse(x, y);
        app.render(c);
        app.down(false);
        app.up();
        assert!(app.drag.is_none());
    }

    #[test]
    fn idle_uses_period_and_click_and_excludes_ineligible_workers() {
        let mut a = play();
        let mut c = Canvas::new();
        let x = a.idle_workers().next().unwrap().id as usize;
        let initial = (a.game.entities[x].x, a.game.entities[x].y);
        let y = a.game.spawn(0, Worker, 28., 37.);
        let dead = a.game.spawn(0, Worker, 28., 39.);
        let sheltered = a.game.spawn(0, Worker, 28., 41.);
        a.game.entities[dead].hp = 0;
        a.game.entities[sheltered].sheltered = true;
        a.game.spawn(3, Worker, 28., 43.);
        assert_eq!(a.idle_workers().count(), 2);
        a.key(190);
        assert_eq!(a.selected, vec![x as u32]);
        assert_eq!(a.cam, initial);
        click(&mut a, &mut c, IDLE.0 + 24, IDLE.1 + 13);
        assert_eq!(a.selected, vec![y as u32]);
        a.key(110);
        assert_eq!(a.selected, vec![x as u32]);
        a.game
            .order(&[x as u32, y as u32], 33., 37., None, false)
            .unwrap();
        a.key(190);
        assert_eq!(a.idle_workers().count(), 0);
        assert_eq!(a.tip, "All villagers are busy.");
    }

    #[test]
    fn raid_pulses_merge_focus_expire_and_do_not_change_the_selection() {
        let mut a = play();
        let mut c = Canvas::new();
        let selected = a.selected.clone();
        let worker = a.game.spawn(0, Worker, 33., 35.);
        let other = a.game.spawn(0, Spear, 33., 36.);
        let enemy = a.game.spawn(3, Worker, 51., 60.);
        let tower = a.game.spawn(0, Tower, 61., 46.);
        let gold = a.game.spawn(NEUTRAL, Gold, 34., 35.);
        a.game
            .order(&[worker as u32], 34., 35., Some(gold as u32), false)
            .unwrap();
        a.activity_before_step();
        a.game.entities[worker].hp -= 9;
        a.game.entities[other].hp = 0;
        a.game.entities[enemy].hp -= 10;
        a.activity_after_step();
        assert_eq!(a.activity.raids.len(), 1);
        assert_eq!(a.activity.raids[0].target, "Gold miners");
        a.key(74);
        assert_eq!(a.cam, (33., 35.));
        a.activity_before_step();
        a.game.entities[tower].hp -= 1;
        a.activity_after_step();
        assert_eq!(a.activity.raids.len(), 2);
        // Click the actual raid chip. The deeds shortcut sits beside it.
        let (x, y, w, h) = ALERT;
        click(&mut a, &mut c, x + w / 2, y + h / 2);
        assert_eq!(a.page, Page::Play);
        assert_eq!(a.cam, (61., 46.));
        assert_eq!(a.selected, selected);
        let (map_x, map_y) = map_point(61., 46.);
        assert_eq!(c.pixels[(map_y * W + map_x) as usize], PAPER);
        for _ in 0..81 {
            a.activity_before_step();
            a.activity_after_step();
        }
        assert!(a.activity.raids.is_empty());
        a.key(74);
        assert_eq!(a.tip, "No recent attacks.");
    }

    #[test]
    fn queue_tracks_alternate_units_research_age_up_and_free_school_jobs() {
        let mut a = play();
        let mut c = Canvas::new();
        let keep = a.selected[0];
        let school = a.game.spawn(0, School, 32., 38.);
        let barracks = a.game.spawn(0, Barracks, 34., 42.);
        let mill = a.game.spawn(0, Mill, 34., 45.);
        let player = &mut a.game.players[0];
        player.food = 4000;
        player.gold = 4000;
        player.age = 2;
        a.game.choose_age(1).unwrap();
        a.game.specialist(barracks as u32, Variant::Guard).unwrap();
        a.game.research(barracks as u32, 0).unwrap();
        a.game.upgrade(mill as u32).unwrap();
        a.game.train(school as u32, Spear).unwrap();
        let inspect = |id: usize, i: usize| a.product(&a.game.entities[id], i);
        assert_eq!(inspect(keep as usize, 0).name, PATHS[0][1][1].name);
        assert_eq!(inspect(barracks, 0).name, "Guard");
        assert_eq!(inspect(barracks, 1).name, RESEARCH[0].name);
        assert_eq!(inspect(barracks, 1).state, Some("Waiting"));
        assert_eq!(inspect(mill, 0).name, "Improved tools");
        assert_eq!(inspect(school, 0).state, Some("Paused"));
        a.key(81);
        a.render(&mut c);
        let rows = || {
            a.activity
                .controls
                .iter()
                .filter_map(|(r, ctrl)| {
                    if let Control::Producer(id) = ctrl {
                        Some((*id, *r))
                    } else {
                        None
                    }
                })
                .collect::<Vec<_>>()
        };
        assert_eq!(rows().len(), 5);
        let target = rows()
            .into_iter()
            .find(|(id, _)| *id == barracks as u32)
            .unwrap()
            .1;
        // Simulate an earlier row leaving the live queue between render and click.
        a.game.cancel(keep).unwrap();
        a.mouse(target.0 + 20, target.1 + 13);
        a.down(false);
        assert_eq!(a.selected, vec![barracks as u32]);
        assert_eq!(a.cam, (34., 42.));
        assert_eq!(a.activity.page, None);
        click(&mut a, &mut c, QUEUE.0 + 24, QUEUE.1 + 13);
        assert_eq!(a.activity.page, Some(0));
        a.key(27);
        assert_eq!(a.page, Page::Play);
        assert_eq!(a.activity.page, None);
    }

    #[test]
    fn queue_paginates_and_never_intercepts_an_active_build_preview() {
        let mut a = play();
        let mut c = Canvas::new();
        for i in 0..PAGE_ROWS + 1 {
            a.game.spawn(0, School, 20. + i as f32, 27.);
        }
        a.key(81);
        click(&mut a, &mut c, 357, 95);
        assert_eq!(a.activity.page, Some(1));
        a.render(&mut c);
        assert_eq!(
            a.activity
                .controls
                .iter()
                .filter(|(_, k)| matches!(k, Control::Producer(_)))
                .count(),
            1
        );
        a.action(Build(Tower));
        a.render(&mut c);
        assert!(a.activity.controls.is_empty());
        assert_eq!(a.activity.page, None);
        a.mouse(IDLE.0 + 30, IDLE.1 + 13);
        assert!(!a.activity_click(false));
        assert_eq!(a.cursor, Some(Build(Tower)));
    }
}
