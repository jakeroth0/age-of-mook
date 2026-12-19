use crate::{
    draw::*,
    sim::{player_cost, Entity, Game, Kind},
    sound::Sound,
};
use Kind::*;
#[path = "ui/capture.rs"]
mod capture;
mod field;
const NAMES: [&str; 6] = ["Mook Heron", "Burd", "Mooch", "Salmon", "Husky", "Josh"];
const COLOR_NAMES: [&str; 6] = [
    "Lime green",
    "Navy blue",
    "Orange",
    "Teal",
    "Pink",
    "Purple",
];
const FOODS: [&str; 6] = [
    "Bagels",
    "Tuna Steaks",
    "Buttered Spaghetti",
    "Tortilla Chips",
    "Pizza Slices",
    "Man Cakes",
];
const MONEY: [&str; 6] = ["PL", "AMD", "AXSM", "V-Bucks", "GME", "Castar"];
const POWER: [&str; 6] = [
    "Sonic Burp",
    "Fish Hook",
    "Bear Blitz",
    "Chip Chord",
    "Camera Flash",
    "Coconut Charge",
];
const MODES: [&str; 4] = ["Free-for-all", "3 vs 3", "2 vs 2 vs 2", "Duel"];
const LABELS: [&str; 26] = [
    "Villager",
    "Scout",
    "Spearman",
    "Archer",
    "Rider",
    "Siege",
    "Monk",
    "Trader",
    "Town Center",
    "House",
    "Barracks",
    "Archery Range",
    "Stable",
    "Workshop",
    "Watchtower",
    "Military School",
    "Market",
    "Monastery",
    "Mill",
    "Lumber Camp",
    "Mining Camp",
    "Food",
    "Wood",
    "Gold",
    "Trade Post",
    "Bud Light",
];
const TUNE: [&str; 8] = [
    "Movement speed",
    "Attack power",
    "Unit health",
    "Attack interval",
    "Gathering rate",
    "Training time",
    "Power strength",
    "Stun / haste time",
];

// A single ramp per panel keeps the interface independent of texture scaling.
const BRASS: u32 = 0xb49359;
const PATINA: u32 = 0x75634a;
const SLATE: u32 = 0x203345;
const MIDNIGHT: u32 = 0x0b1621;
fn panel(c: &mut Canvas, (x, y, w, h): Rect, light: u32, dark: u32) {
    for row in 0..h {
        let mix = (255 * row / (h - 1).max(1)) as u32;
        c.rect((x, y + row, w, 1), blend(light, dark, mix));
    }
}
fn tab(c: &mut Canvas, r: Rect, hover: bool, active: bool, primary: bool) {
    let (x, y, w, h) = r;
    let (top, base, edge) = if primary {
        if hover {
            (0xffe6ad, 0xd5ac63, 0xffeeca)
        } else {
            (0xefd49b, 0xc49550, 0xf1d6a0)
        }
    } else if active {
        (0x473e32, 0x282623, BRASS)
    } else if hover {
        (0x354c60, 0x1c2f41, BRASS)
    } else {
        (SLATE, 0x101f2d, 0x425361)
    };
    panel(c, r, top, base);
    c.border(r, edge);
    if primary {
        c.border((x + 3, y + 3, w - 6, h - 6), 0x9e763f);
    } else {
        c.shade((x + 1, y + 1, w - 2, 1), PAPER, 16);
        if active {
            c.rect((x + 1, y + h - 3, w - 2, 2), GOLD);
        }
    }
}
fn fit(text: &str, mut size: i32, width: i32, face: usize) -> i32 {
    while size > 11 && Canvas::width(text, size, face) > width {
        size -= 1
    }
    size
}
fn specimen(c: &mut Canvas, id: usize, (x, y, w, h): Rect) {
    let source = &c.images[id];
    if source.w <= 0 || source.h <= 0 {
        return;
    }
    let scale = (w as f32 / source.w as f32).min(h as f32 / source.h as f32);
    let sw = (source.w as f32 * scale).round() as i32;
    let sh = (source.h as f32 * scale).round() as i32;
    c.blit(id, (x + (w - sw) / 2, y + (h - sh) / 2, sw, sh), false, 256);
}
fn label(k: Kind) -> &'static str {
    LABELS[k as usize]
}
fn sprite(p: usize, k: Kind) -> usize {
    4 * (26 * (p % 6) + k as usize)
}
fn troop(k: Kind) -> bool {
    (k as usize) < 8
}
fn military(k: Kind) -> bool {
    matches!(k, Scout | Archer | Spear | Siege | Rider)
}
fn rect(a: (i32, i32), b: (i32, i32)) -> Rect {
    (
        a.0.min(b.0),
        a.1.min(b.1),
        (a.0 - b.0).abs() + 1,
        (a.1 - b.1).abs() + 1,
    )
}
#[derive(PartialEq, Clone, Copy, Debug)]
enum Page {
    Home,
    Play,
    Pause,
    Dev,
    Help,
    Result,
}
#[derive(PartialEq, Clone, Copy, Debug)]
enum Action {
    Choose(usize),
    ArmyColor(usize),
    DefaultColor,
    Format(usize),
    Start,
    Pause,
    Resume,
    Home,
    More,
    Help,
    Dev,
    Back,
    Tune(usize, i32),
    Scope(usize),
    Value(usize),
    ResetUnit,
    Reset,
    Apply,
    Music,
    Voices,
    Speed,
    Army,
    Workers,
    Focus,
    Power,
    Stop,
    Attack,
    Train(Kind),
    Build(Kind),
    Age,
    Cancel,
    Tools,
}
use Action::*;
pub struct App {
    game: Game,
    me: usize,
    swatches: [usize; 6],
    mode: usize,
    page: Page,
    back: Page,
    pos: (i32, i32),
    drag: Option<(i32, i32)>,
    selected: Vec<u32>,
    controls: Vec<(Rect, Action)>,
    cursor: Option<Action>,
    cam: (f32, f32),
    zoom: f32,
    phase: f32,
    elapsed: f32,
    rate: f32,
    previous: Vec<(f32, f32)>,
    terrain: field::Ground,
    landmarks: Vec<(f32, f32)>,
    seen: [u8; 6400],
    hint: String,
    tip: String,
    until: f32,
    pub held: [bool; 256],
    mark: Option<(f32, f32, f32, u32)>,
    sound: Sound,
    tuning: [u16; 8],
    draft: [u16; 8],
    scope: usize,
    edits: [[u16; 5]; 8],
    page2: bool,
}
impl App {
    pub fn new() -> Self {
        Self {
            game: Game::new(4, 0),
            me: 4,
            swatches: DEFAULT_SWATCHES,
            mode: 0,
            page: Page::Home,
            back: Page::Home,
            pos: (-1, -1),
            drag: None,
            selected: vec![],
            controls: vec![],
            cursor: None,
            cam: (0., 0.),
            zoom: 1.,
            phase: 0.,
            elapsed: 0.,
            rate: 1.,
            previous: vec![],
            terrain: field::Ground::new(),
            landmarks: vec![],
            seen: [0; 6400],
            hint: String::new(),
            tip: String::new(),
            until: 0.,
            held: [false; 256],
            mark: None,
            sound: Sound::new(),
            tuning: [100; 8],
            draft: [100; 8],
            scope: 8,
            edits: [[100; 5]; 8],
            page2: false,
        }
    }
    fn start(&mut self) {
        let units = self.game.units;
        self.game = Game::new(self.me, self.mode);
        self.game.set_units(units);
        self.game.set_tuning(self.tuning);
        self.landmarks = self
            .game
            .entities
            .iter()
            .filter(|e| e.kind == Keep)
            .map(|e| (e.x, e.y))
            .collect();
        self.page = Page::Play;
        self.rate = 1.;
        self.zoom = 1.;
        self.phase = 0.;
        self.seen.fill(0);
        self.previous.clear();
        self.mark = None;
        self.focus();
        self.discover();
        self.sound.cue(0);
        self.note("Train villagers at the Town Center. Select a villager to build.  F2 opens the field guide.");
    }
    fn focus(&mut self) {
        if let Some(e) = self
            .game
            .entities
            .iter()
            .find(|e| e.p == self.me && e.kind == Keep && e.hp > 0)
        {
            self.cam = (e.x - 0.65, e.y - 0.65);
            self.selected = vec![e.id];
            self.cursor = None;
            self.page2 = false
        }
    }
    fn note(&mut self, text: &str) {
        self.tip = text.to_string();
        self.until = self.elapsed + 3.8
    }
    fn selected(&self) -> Option<&Entity> {
        self.selected
            .first()
            .and_then(|&i| self.game.entities.get(i as usize))
            .filter(|e| e.hp > 0)
    }
    fn voice(&mut self, action: usize) {
        if let Some(e) = self.selected() {
            let k = e.kind;
            if e.p == self.me && troop(k) {
                self.sound.voice(k as usize, action)
            }
        }
    }
    fn select_group(&mut self, workers: bool) {
        self.selected = self
            .game
            .entities
            .iter()
            .filter(|e| {
                e.hp > 0
                    && e.p == self.me
                    && if workers {
                        e.kind == Worker
                    } else {
                        military(e.kind)
                    }
            })
            .map(|e| e.id)
            .collect();
        self.cursor = None;
        self.page2 = false;
        self.voice(0);
        if self.selected.is_empty() {
            self.note("No matching units yet.")
        }
    }
    fn action(&mut self, a: Action) {
        self.drag = None;
        let id = self.selected.first().copied().unwrap_or(u32::MAX);
        let result = match a {
            Choose(i) => {
                if self.me != i {
                    self.swatches = DEFAULT_SWATCHES;
                }
                self.me = i;
                self.sound.cue(0);
                return;
            }
            ArmyColor(i) => {
                // This skirmish has one seat per clan. Give the displaced bot
                // our default, so all other seats keep their original colors.
                self.swatches = DEFAULT_SWATCHES;
                self.swatches.swap(self.me, i);
                self.sound.cue(0);
                return;
            }
            DefaultColor => {
                self.swatches = DEFAULT_SWATCHES;
                return;
            }
            Format(i) => {
                self.mode = i;
                return;
            }
            Start => {
                self.start();
                return;
            }
            Pause => {
                self.page = Page::Pause;
                return;
            }
            Resume => {
                self.page = Page::Play;
                return;
            }
            Home => {
                self.page = Page::Home;
                self.sound.battle(false);
                return;
            }
            Dev | Help => {
                self.back = self.page;
                self.page = if a == Dev { Page::Dev } else { Page::Help };
                self.draft = self.tuning;
                self.edits = self.game.units;
                self.scope = if self.back == Page::Home {
                    8
                } else {
                    self.selected()
                        .filter(|e| troop(e.kind))
                        .map_or(8, |e| e.kind as usize)
                };
                return;
            }
            Back => {
                self.page = self.back;
                return;
            }
            Reset => {
                self.draft = [100; 8];
                self.edits = [[100; 5]; 8];
                return;
            }
            Scope(n) => {
                self.scope = n;
                return;
            }
            ResetUnit => {
                self.edits[self.scope] = [100; 5];
                return;
            }
            Tune(i, _) | Value(i) => {
                let value = if self.scope == 8 {
                    &mut self.draft[i]
                } else {
                    &mut self.edits[self.scope][i]
                };
                let pct = match a {
                    Tune(_, d) => *value as i32 + d,
                    _ => (((self.pos.0 - 665) as f32 * 50. / 164.).round() as i32) * 5,
                };
                *value = pct.clamp(if i >= 6 { 0 } else { 25 }, 250) as u16;
                return;
            }
            Apply => {
                self.tuning = self.draft;
                self.game.set_tuning(self.tuning);
                self.game.set_units(self.edits);
                self.page = self.back;
                return;
            }
            Music => {
                self.sound.toggle_music();
                return;
            }
            Voices => {
                self.sound.toggle_voice();
                return;
            }
            Speed => {
                self.rate = if self.rate < 2. {
                    2.
                } else if self.rate < 3. {
                    3.
                } else {
                    1.
                };
                return;
            }
            Focus => {
                self.focus();
                self.page = Page::Play;
                return;
            }
            Workers | Army => {
                self.select_group(a == Workers);
                return;
            }
            More => {
                self.page2 = !self.page2;
                return;
            }
            Build(_) | Attack | Power => {
                self.cursor = if self.cursor == Some(a) {
                    None
                } else {
                    Some(a)
                };
                return;
            }
            Stop => self.game.stop(&self.selected),
            Train(k) => self.game.train(id, k),
            Age => self.game.age_up(),
            Tools => self.game.upgrade(id),
            Cancel => self.game.cancel(id),
        };
        match result {
            Ok(()) => self.sound.cue(0),
            Err(msg) => self.note(msg),
        }
    }
    pub fn key(&mut self, key: usize) {
        if key == 27 {
            match self.page {
                Page::Play if self.cursor.is_some() || self.drag.is_some() => {
                    self.cursor = None;
                    self.drag = None
                }
                Page::Play => self.action(Pause),
                Page::Pause => self.action(Resume),
                Page::Dev | Page::Help => self.action(Back),
                Page::Result => self.action(Home),
                _ => {}
            }
            return;
        }
        if key == 77 {
            self.action(Music);
            return;
        }
        if key == 78 {
            self.action(Voices);
            return;
        }
        if matches!(self.page, Page::Play | Page::Home | Page::Pause) {
            if key == 112 {
                self.action(Dev);
                return;
            }
            if key == 113 {
                self.action(Help);
                return;
            }
        }
        match self.page {
            Page::Home => match key {
                13 => self.action(Start),
                49..=54 => self.action(Choose(key - 49)),
                67 => self.action(ArmyColor((self.swatches[self.me] + 1) % 6)),
                _ => {}
            },
            Page::Play => match key {
                72 => self.action(Focus),
                86 => self.action(Workers),
                70 => self.action(Army),
                82 => self.action(Power),
                88 => self.action(Attack),
                32 => self.action(Stop),
                80 => self.action(Pause),
                46 => {
                    if self.selected().is_some_and(|e| !e.queue.is_empty()) {
                        self.action(Cancel)
                    }
                }
                49..=57 => {
                    if let Some(a) = self.context().get(key - 49) {
                        self.action(*a)
                    }
                }
                _ => {}
            },
            Page::Pause if key == 80 => self.action(Resume),
            Page::Dev if key == 13 => self.action(Apply),
            _ => {}
        }
    }
    pub fn inactive(&mut self) {
        self.held.fill(false);
        self.drag = None;
        if self.page == Page::Play {
            self.page = Page::Pause
        }
    }
    pub fn mouse(&mut self, x: i32, y: i32) {
        self.pos = (x, y)
    }
    pub fn wheel(&mut self, up: bool) {
        if self.page != Page::Play {
            return;
        }
        let pt = self.unproject(self.pos);
        self.zoom = (self.zoom * if up { 1.12 } else { 1. / 1.12 }).clamp(0.62, 2.);
        let end = self.unproject(self.pos);
        self.cam = (
            (self.cam.0 + pt.0 - end.0).clamp(0., 80.),
            (self.cam.1 + pt.1 - end.1).clamp(0., 80.),
        );
    }
    pub fn down(&mut self, right: bool) {
        self.drag = None;
        if let Some((_, a)) = self
            .controls
            .iter()
            .rev()
            .find(|(r, _)| inside(*r, self.pos))
            .copied()
        {
            if !right {
                self.action(a)
            };
            self.controls.clear();
            return;
        }
        if self.page != Page::Play {
            return;
        }
        if inside((13, 566, 184, 138), self.pos) {
            let point = (
                (self.pos.0 - 13) as f32 / 2.3,
                (self.pos.1 - 566) as f32 / 1.725,
            );
            if !right {
                self.cam = point
            } else {
                self.command_at(point, None)
            }
            return;
        }
        if !(60..550).contains(&self.pos.1) {
            return;
        }
        if right && self.cursor.is_some() {
            self.cursor = None;
            return;
        }
        if right || self.cursor.is_some() {
            let target = self.hit();
            let pt = self.unproject(self.pos);
            self.command_at(pt, target)
        } else {
            self.drag = Some(self.pos)
        }
    }
    fn command_at(&mut self, (x, y): (f32, f32), target: Option<u32>) {
        let mut color = PAPER;
        let a = self.cursor.take();
        if matches!(a, Some(Build(_) | Power))
            && (!(0.0..80.).contains(&x)
                || !(0.0..80.).contains(&y)
                || self.seen[y as usize * 80 + x as usize] < 2)
        {
            self.cursor = a;
            self.note("Choose a visible location.");
            return;
        }
        let result = match a {
            Some(Build(k)) => {
                let pos = target
                    .and_then(|i| self.game.entities.get(i as usize))
                    .filter(|e| matches!((k, e.kind), (Lumber, Wood) | (Mill, Food) | (Mine, Gold)))
                    .map_or((x, y), |e| (e.x, e.y));
                self.game.build(&self.selected, k, pos.0, pos.1)
            }
            Some(Power) => {
                color = GOLD;
                self.game.power(x, y)
            }
            _ => {
                if a == Some(Attack) {
                    color = RED
                };
                self.game.order(
                    &self.selected,
                    x,
                    y,
                    if a.is_some() { None } else { target },
                    a == Some(Attack),
                )
            }
        };
        match result {
            Ok(()) => {
                self.mark = Some((x, y, self.elapsed, color));
                if a == Some(Power) {
                    self.sound.cue(2)
                } else {
                    self.voice(if a.is_some() || target.is_some() {
                        2
                    } else {
                        1
                    })
                }
            }
            Err(msg) => {
                self.note(msg);
                self.cursor = a
            }
        }
    }
    pub fn up(&mut self) {
        let Some(begin) = self.drag.take() else {
            return;
        };
        if self.page != Page::Play {
            return;
        }
        let boxrect = rect(begin, self.pos);
        let mut ids = if boxrect.2 > 6 || boxrect.3 > 6 {
            self.game
                .entities
                .iter()
                .filter(|e| {
                    e.p == self.me && e.hp > 0 && troop(e.kind) && {
                        let (x, y) = self.project(e.x, e.y);
                        inside(boxrect, (x, y - 14)) || inside(boxrect, (x, y))
                    }
                })
                .map(|e| e.id)
                .collect::<Vec<_>>()
        } else {
            self.hit().into_iter().collect()
        };
        if self.held[16]
            && ids.iter().chain(self.selected.iter()).all(|&i| {
                self.game.entities[i as usize].p == self.me
                    && troop(self.game.entities[i as usize].kind)
            })
        {
            ids.extend(self.selected.iter());
            ids.sort_unstable();
            ids.dedup()
        }
        self.selected = ids;
        self.page2 = false;
        self.voice(0);
    }
    pub fn update(&mut self, dt: f32) {
        self.elapsed += dt;
        if self.page != Page::Play {
            return;
        }
        let axis = |a: usize, b: usize| if self.held[a] || self.held[b] { 1. } else { 0. };
        let dx = (axis(68, 39) - axis(65, 37)) * dt * 14. / self.zoom;
        let dy = (axis(83, 40) - axis(87, 38)) * dt * 19. / self.zoom;
        self.cam = (
            (self.cam.0 + dx + dy).clamp(0., 80.),
            (self.cam.1 - dx + dy).clamp(0., 80.),
        );
        self.phase += dt * self.rate * 10.;
        while self.phase >= 1. {
            self.phase -= 1.;
            self.previous.clear();
            self.previous
                .extend(self.game.entities.iter().map(|e| (e.x, e.y)));
            self.game.step();
            if self.game.tick % 4 == 0 {
                self.discover()
            }
            self.selected
                .retain(|&i| self.game.entities[i as usize].hp > 0);
            if self.game.winner.is_some()
                || self.game.players[self.me].dead
                    && !self
                        .game
                        .players
                        .iter()
                        .any(|p| !p.dead && p.team == self.game.players[self.me].team)
            {
                self.page = Page::Result;
                self.sound.battle(false);
                break;
            }
            let mut combat = false;
            for e in &self.game.entities {
                if e.hp > 0
                    && e.hit > 0
                    && e.hit == self.game.tick
                    && e.p == self.me
                    && military(e.kind)
                {
                    combat = true;
                    break;
                }
            }
            if combat {
                self.sound.cue(1)
            }
            self.sound.battle(combat);
        }
    }
    fn context(&self) -> Vec<Action> {
        let Some(e) = self.selected() else {
            return vec![Workers, Army, Focus];
        };
        if e.p != self.me || e.progress < 1. {
            return vec![Workers, Army, Focus];
        }
        let mut a = match e.kind {
            Worker if !self.page2 => vec![
                Build(House),
                Build(Mill),
                Build(Lumber),
                Build(Mine),
                Build(Barracks),
                Build(Range),
                Build(Stable),
                More,
            ],
            Worker => {
                let mut b = vec![
                    Build(Tower),
                    Build(Workshop),
                    Build(Market),
                    Build(Monastery),
                ];
                if self.me == 0 {
                    b.push(Build(School))
                }
                b.push(More);
                b
            }
            Keep => vec![Train(Worker), Train(Scout), Age, Train(Monk)],
            Barracks => vec![Train(Spear)],
            Range => vec![Train(Archer)],
            Stable => vec![Train(Rider)],
            Workshop => vec![Train(Siege)],
            Monastery => vec![Train(Monk)],
            Market => vec![Train(Trader)],
            School => vec![Train(Spear), Train(Archer), Train(Rider), Train(Siege)],
            Mill | Mine | Lumber if !e.upgraded => vec![Tools],
            k if troop(k) => vec![Attack, Stop, Workers, Army],
            _ => vec![Workers, Army, Focus],
        };
        if !e.queue.is_empty() {
            a.push(Cancel)
        }
        a
    }
}

impl App {
    fn button(&mut self, c: &mut Canvas, r: Rect, a: Action, text: &str, style: u8) {
        let over = inside(r, self.pos);
        let accent = style > 0 || self.cursor == Some(a);
        let (x, y, w, h) = r;
        tab(c, r, over, accent, style == 2);
        let font = fit(text, if h > 42 { 19 } else { 16 }, w - 14, 1);
        c.center(
            x + w / 2,
            y + h / 2 + font * 35 / 100,
            text,
            font,
            if style == 2 {
                INK
            } else if accent || over {
                GOLD
            } else {
                PAPER
            },
            1,
        );
        self.controls.push((r, a))
    }
    fn color_picker(&mut self, c: &mut Canvas) {
        let chosen = self.swatches[self.me];
        let mut preview = chosen;
        for i in 0..6 {
            let x = 464 + i as i32 * 43;
            let area = (x, 503, 38, 33);
            let over = inside(area, self.pos);
            if over {
                preview = i;
            }
            let active = i == chosen;
            c.rect(area, INK);
            c.border(
                area,
                if over {
                    PAPER
                } else if active {
                    GOLD
                } else {
                    BORDER
                },
            );
            c.rect((x + 4, 507, 30, 25), c.palette[i]);
            if active {
                c.border((x + 1, 504, 36, 31), GOLD);
                // Pale check edged in ink stays visible on both navy and lime.
                for (shift, color) in [(2, INK), (1, INK), (0, PAPER), (-1, PAPER)] {
                    c.line((x + 11, 518 + shift), (x + 17, 524 + shift), color);
                    c.line((x + 17, 524 + shift), (x + 27, 513 + shift), color);
                }
            }
            self.controls.push((area, ArmyColor(i)));
        }
        c.text(464, 488, "COLOR", 12, SOFT, 1);
        c.text(521, 489, COLOR_NAMES[preview], 16, PAPER, 1);
        self.button(c, (630, 468, 87, 28), DefaultColor, "Default", 0);
    }
    fn deck(&mut self, c: &mut Canvas) {
        c.blit(1010, (0, 0, W, H), false, 256);
        c.shade((0, 0, W, H), 0x081320, 146);
        for y in 392..H {
            c.shade((0, y, W, 1), MIDNIGHT, ((y - 392) * 221 / (H - 392)) as u32);
        }
        panel(c, (0, 0, W, 66), 0x172839, MIDNIGHT);
        c.rect((0, 65, W, 1), PATINA);
        c.text(43, 42, "Age of Mook", 28, GOLD, 2);
        c.rect((271, 21, 1, 24), PATINA);
        c.text(293, 39, "SKIRMISH", 14, SOFT, 1);
        self.button(c, (907, 14, 156, 37), Help, "F2   Field guide", 0);
        self.button(
            c,
            (1077, 14, 159, 37),
            Dev,
            if self.tuning == [100; 8] && self.game.units == [[100; 5]; 8] {
                "F1   Dev Mode"
            } else {
                "Dev Mode   /   ON"
            },
            if self.tuning == [100; 8] && self.game.units == [[100; 5]; 8] {
                0
            } else {
                1
            },
        );
        let heading = "Choose your clan";
        let padding = Canvas::width(heading, 40, 2) / 2 + 28;
        for side in [-1, 1] {
            let x = 640 + side * padding;
            c.line((x + 8 * side, 111), (x + 96 * side, 111), BRASS);
            for i in -4i32..=4 {
                let r = 4 - i.abs();
                c.rect((x - r, 111 + i, 2 * r + 1, 1), GOLD);
            }
        }
        c.center(640, 126, heading, 40, PAPER, 2);
        for i in 0..6 {
            let x = 43 + i as i32 * 201;
            let r = (x, 158, 189, 282);
            let selected = i == self.me;
            let hover = inside(r, self.pos);
            c.rect(
                (x - 2, 156, 193, 286),
                if selected {
                    GOLD
                } else if hover {
                    PAPER
                } else {
                    0x655b4b
                },
            );
            c.blit(1000 + i, (x, 158, 189, 255), false, 256);
            if !selected && !hover {
                c.shade(r, INK, 47)
            }
            for t in 0..94 {
                c.shade((x, 319 + t, 189, 1), 0x07111d, (t * 255 / 93) as u32)
            }
            c.rect((x, 413, 189, 27), 0x07111d);
            c.center(
                x + 94,
                395,
                NAMES[i],
                if i == 0 { 22 } else { 27 },
                if selected { GOLD } else { PAPER },
                2,
            );
            c.center(
                x + 94,
                422,
                ["ENGINEER", "ANGLER", "RAIDER", "BARD", "WARDEN", "BUILDER"][i],
                13,
                if selected { PAPER } else { SOFT },
                1,
            );
            if selected {
                c.border((x + 3, 161, 183, 276), GOLD);
                c.rect((x + 72, 438, 45, 4), GOLD);
                for i in 0..7 {
                    c.rect((x + 88 + i, 442 + i, 13 - i * 2, 1), GOLD);
                }
            }
            // A small hanging pennant identifies each army on the clan cards.
            let center = x + 28;
            for y in 0..34 {
                let half = 14 - (y - 24).max(0);
                c.rect((center - half - 1, 158 + y, 2 * half + 3, 1), GOLD);
                c.rect((center - half, 158 + y, 2 * half + 1, 1), c.player_color(i));
            }
            c.rect((center - 5, 192, 11, 1), GOLD);
            c.center(
                center,
                180,
                &(i + 1).to_string(),
                16,
                if matches!(self.swatches[i], 1 | 5) {
                    PAPER
                } else {
                    INK
                },
                1,
            );
            self.controls.push((r, Choose(i)));
        }
        panel(c, (41, 459, 1198, 89), 0x1b2c3c, MIDNIGHT);
        c.border((41, 459, 1198, 89), PATINA);
        for x in [443, 734, 1022] {
            c.rect((x, 476, 1, 54), 0x425361);
        }
        c.text(65, 491, POWER[self.me], 22, GOLD, 2);
        c.text(
            65,
            521,
            [
                "A blast damages enemies and stuns troops.",
                "Pull enemies into a tight, stunned cluster.",
                "Smash tightly packed opponents.",
                "Hit a wide area with a shower of chips.",
                "Blind enemy troops and defenses.",
                "Heal and hasten your troops.",
            ][self.me],
            17,
            PAPER,
            0,
        );
        self.color_picker(c);
        for (id, tx, text) in [(1020, 747, FOODS[self.me]), (1030, 1042, MONEY[self.me])] {
            c.blit(id + self.me, (tx, 481, 44, 44), false, 256);
            c.text(
                tx + 55,
                495,
                if id == 1020 { "FOOD" } else { "GOLD" },
                12,
                SOFT,
                1,
            );
            c.text(tx + 55, 522, text, 18, PAPER, 1);
        }
        c.text(43, 587, "MATCH TYPE    /    LOCAL BOTS", 13, SOFT, 1);
        for i in 0..4 {
            self.button(
                c,
                (43 + i as i32 * 201, 600, 189, 52),
                Format(i),
                MODES[i],
                if self.mode == i { 1 } else { 0 },
            )
        }
        self.button(
            c,
            (881, 592, 356, 60),
            Start,
            "START BATTLE     /     ENTER",
            2,
        );
        self.audio_buttons(c, 46, 670);
        c.text(
            877,
            690,
            "Three ages     /     200 population per clan",
            16,
            SOFT,
            0,
        );
    }
    fn audio_buttons(&mut self, c: &mut Canvas, x: i32, y: i32) {
        self.button(
            c,
            (x, y, 150, 32),
            Music,
            if self.sound.music {
                "M    Music on"
            } else {
                "M    Music off"
            },
            0,
        );
        self.button(
            c,
            (x + 160, y, 150, 32),
            Voices,
            if self.sound.voices {
                "N    Voices on"
            } else {
                "N    Voices off"
            },
            0,
        );
    }
    fn modal(&mut self, c: &mut Canvas) {
        c.shade((0, 0, W, H), 0x020911, 184);
        let top = if self.page == Page::Dev || self.page == Page::Help {
            54
        } else {
            155
        };
        let left = if self.page == Page::Dev { 205 } else { 300 };
        panel(
            c,
            (left, top, W - 2 * left, H - top * 2),
            0x192a39,
            MIDNIGHT,
        );
        c.border((left, top, W - 2 * left, H - top * 2), GOLD);
        c.border(
            (left + 6, top + 6, W - 2 * left - 12, H - top * 2 - 12),
            0x4b4c41,
        );
        match self.page {
            Page::Pause => {
                c.center(640, 226, "Battle paused", 34, GOLD, 2);
                for (i, (a, s)) in [
                    (Resume, "Resume"),
                    (
                        Speed,
                        if self.rate == 1. {
                            "Speed    1x"
                        } else if self.rate == 2. {
                            "Speed    2x"
                        } else {
                            "Speed    3x"
                        },
                    ),
                    (Dev, "F1   Dev Mode"),
                    (Help, "F2   Field guide"),
                    (Home, "End skirmish"),
                    (Focus, "Town Center"),
                ]
                .iter()
                .enumerate()
                {
                    self.button(
                        c,
                        (363 + i as i32 % 2 * 288, 265 + i as i32 / 2 * 66, 267, 49),
                        *a,
                        s,
                        if i == 0 { 2 } else { 0 },
                    )
                }
                self.audio_buttons(c, 485, 487)
            }
            Page::Result => {
                let win = self
                    .game
                    .winner
                    .is_some_and(|i| self.game.players[i].team == self.game.players[self.me].team);
                c.center(
                    640,
                    245,
                    if win { "Victory" } else { "Defeat" },
                    46,
                    GOLD,
                    2,
                );
                c.center(
                    640,
                    306,
                    if win {
                        "Your side holds the last Town Centers."
                    } else {
                        "Your last Town Center has fallen."
                    },
                    21,
                    PAPER,
                    0,
                );
                c.center(
                    640,
                    358,
                    &format!(
                        "{}   /   {}:{:02}   /   Age {}",
                        NAMES[self.me],
                        self.game.tick / 600,
                        self.game.tick % 600 / 10,
                        self.game.players[self.me].age
                    ),
                    19,
                    SOFT,
                    1,
                );
                self.button(c, (360, 441, 265, 60), Home, "Choose clan", 0);
                self.button(c, (652, 441, 265, 60), Start, "Play again", 2);
            }
            Page::Dev => {
                c.center(735, 119, "Dev Mode", 38, GOLD, 2);
                c.center(316, 116, "TUNE BY", 16, SOFT, 1);
                c.rect((415, 83, 1, 550), BORDER);
                for slot in 0..9 {
                    let i = (slot + 8) % 9;
                    let name = if i == 8 { "All units" } else { LABELS[i] };
                    let edited = if i == 8 {
                        self.draft != [100; 8]
                    } else {
                        self.edits[i] != [100; 5]
                    };
                    let caption = if edited {
                        format!("{}  *", name)
                    } else {
                        name.to_string()
                    };
                    self.button(
                        c,
                        (233, 140 + slot as i32 * 52, 164, 44),
                        Scope(i),
                        &caption,
                        if self.scope == i { 2 } else { 0 },
                    );
                }
                c.center(315, 628, "*   Modified", 15, SOFT, 0);
                let global = self.scope == 8;
                let subtitle = if global {
                    "Global settings for every clan"
                } else {
                    "Unit modifiers multiply the global settings"
                };
                c.center(735, 150, subtitle, 18, SOFT, 0);
                let count = if global { 8 } else { 5 };
                for i in 0..count {
                    let y = 178 + i as i32 * 48;
                    let field = if !global && i == 4 { 5 } else { i };
                    c.text(445, y + 23, TUNE[field], 18, PAPER, 1);
                    let pct = if global {
                        self.draft[i]
                    } else {
                        self.edits[self.scope][i]
                    };
                    c.rect((665, y + 15, 164, 4), BORDER);
                    let dist = pct as i32 * 164 / 250;
                    c.rect((665, y + 15, dist, 4), if pct == 100 { SOFT } else { GOLD });
                    c.rect((663 + dist, y + 10, 5, 14), PAPER);
                    self.controls.push(((659, y, 176, 35), Value(i)));
                    self.button(c, (851, y, 40, 35), Tune(i, -5), "-", 0);
                    self.button(c, (983, y, 40, 35), Tune(i, 5), "+", 0);
                    c.center(
                        937,
                        y + 23,
                        &format!("{}%", pct),
                        17,
                        if pct == 100 { PAPER } else { GOLD },
                        1,
                    );
                }
                if !global {
                    let k = self.scope;
                    let effective =
                        |i: usize| (self.draft[i] as u32 * self.edits[k][i] as u32 + 50) / 100;
                    c.center(
                        735,
                        456,
                        &format!(
                            "{}   /   {}% speed   /   {}% health",
                            LABELS[k],
                            effective(0),
                            effective(2)
                        ),
                        19,
                        GOLD,
                        1,
                    );
                    c.center(
                        735,
                        486,
                        "Lower intervals mean faster attacks. Civilian roles stay the same.",
                        16,
                        SOFT,
                        0,
                    );
                    self.button(
                        c,
                        (590, 506, 290, 40),
                        ResetUnit,
                        &format!("Reset {}", LABELS[k]),
                        0,
                    );
                }
                self.button(c, (445, 585, 160, 43), Back, "Cancel", 0);
                self.button(c, (620, 585, 160, 43), Reset, "Reset all", 0);
                self.button(c, (795, 585, 228, 43), Apply, "Apply changes", 2);
            }
            Page::Help => {
                c.center(640, 121, "Field guide", 37, GOLD, 2);
                for (i, (k, s)) in [
                    ("Objective", "Destroy the other sides' Town Centers."),
                    (
                        "Left click / drag",
                        "Select a unit, building or group. Shift adds troops.",
                    ),
                    (
                        "Right click",
                        "Move, fight, gather, trade or pick up a relic.",
                    ),
                    (
                        "W A S D   /   wheel",
                        "Pan and zoom. Click the minimap to jump.",
                    ),
                    ("H   /   F   /   V", "Select home, army or all villagers."),
                    ("X   /   Space", "Attack-move or stop the selected units."),
                    ("1 to 9", "Use the matching action in the lower panel."),
                    ("R", "Aim your power and left-click a visible point."),
                    (
                        "Army",
                        "Spears beat riders, riders beat bows, bows beat spears.",
                    ),
                    (
                        "Economy",
                        "Place mills and camps on matching resource nodes.",
                    ),
                    (
                        "Age II",
                        "Send traders to posts and monks to Bud Light cans.",
                    ),
                    (
                        "Esc   /   F1",
                        "Cancel targeting or pause. F1 adjusts balance.",
                    ),
                ]
                .iter()
                .enumerate()
                {
                    let y = 168 + i as i32 * 34;
                    c.text(339, y, k, 16, GOLD, 1);
                    c.text(521, y, s, 16, PAPER, 0)
                }
                self.button(c, (488, 584, 304, 44), Back, "Back", 2)
            }
            _ => {}
        }
    }
    pub fn render(&mut self, c: &mut Canvas) {
        c.set_swatches(self.swatches);
        self.controls.clear();
        self.hint.clear();
        if self.page == Page::Home
            || matches!(self.page, Page::Dev | Page::Help) && self.back == Page::Home
        {
            self.deck(c)
        } else {
            self.field(c);
            self.hud(c)
        }
        if !matches!(self.page, Page::Play | Page::Home) {
            self.controls.clear();
            self.modal(c)
        }
    }
}
impl App {
    fn group_summary(&self, c: &mut Canvas) {
        // A selection box contains only friendly troops. Show collective health
        // and the actual unit mix instead of the first member's condition.
        let mut counts = [0; 8];
        let (mut hp, mut full) = (0, 0);
        for &id in &self.selected {
            let e = &self.game.entities[id as usize];
            if troop(e.kind) {
                counts[e.kind as usize] += 1;
                hp += e.hp;
                full += e.max_hp;
            }
        }
        let kinds = [Worker, Scout, Spear, Archer, Rider, Siege, Monk, Trader];
        let width = (183 / counts.iter().filter(|&&n| n > 0).count().max(1) as i32).min(45);
        let mut x = 219;
        for (kind, count) in kinds.into_iter().zip(counts) {
            if count == 0 {
                continue;
            }
            let id = if kind == Siege && self.me == 0 && self.game.players[self.me].age < 3 {
                900
            } else {
                sprite(self.me, kind)
            };
            specimen(c, id, (x, 643, width - 2, 38));
            c.center(x + width / 2, 698, &count.to_string(), 14, PAPER, 1);
            x += width;
        }
        c.text(
            219,
            589,
            &format!("{} units", self.selected.len()),
            20,
            GOLD,
            2,
        );
        c.text(219, 617, &format!("{hp} / {full} HP"), 16, SOFT, 0);
        c.rect((219, 630, 183, 5), BORDER);
        c.rect(
            (219, 630, 183 * hp / full.max(1), 5),
            c.player_color(self.me),
        );
    }

    fn hud(&mut self, c: &mut Canvas) {
        panel(c, (0, 0, W, 60), 0x1c2d3d, MIDNIGHT);
        c.rect((0, 59, W, 1), BRASS);
        let me = self.me;
        let p = &self.game.players[me];
        let age = p.age;
        let cooldown = p.cooldown;
        c.blit(1000 + me, (14, 7, 33, 45), false, 256);
        c.border((13, 6, 35, 47), BRASS);
        c.rect((14, 48, 33, 4), c.player_color(me));
        c.text(58, 27, NAMES[me], fit(NAMES[me], 19, 111, 2), PAPER, 2);
        c.text(
            58,
            46,
            &format!(
                "AGE {}   /   T{}",
                ["I", "II", "III"][age as usize - 1],
                p.team + 1
            ),
            12,
            GOLD,
            1,
        );
        for x in [169, 377, 446, 592, 731, 829] {
            c.rect((x, 14, 1, 31), 0x3c4b57);
        }
        for (i, (name, n)) in [
            (FOODS[me], p.food.to_string()),
            ("Wood", p.wood.to_string()),
            (MONEY[me], p.gold.to_string()),
            ("Population", format!("{}/{}", p.pop, p.cap)),
            ("Relics", p.relics.to_string()),
        ]
        .iter()
        .enumerate()
        {
            let x = match i {
                0 => 221,
                1 => 391,
                2 => 502,
                3 => 610,
                _ => 757,
            };
            if i == 0 || i == 2 {
                c.blit(
                    if i == 0 { 1020 + me } else { 1030 + me },
                    (x - 42, 13, 36, 36),
                    false,
                    256,
                )
            }
            c.text(x, 22, name, 14, SOFT, 0);
            c.text(x, 46, n, 20, PAPER, 1)
        }
        let tick = self.game.tick;
        c.text(
            850,
            37,
            &format!("{:02}:{:02}", tick / 600, tick % 600 / 10),
            19,
            GOLD,
            1,
        );
        self.button(c, (932, 11, 90, 37), Speed, &format!("{}x", self.rate), 0);
        self.button(
            c,
            (1034, 11, 110, 37),
            Dev,
            "Dev Mode",
            if self.tuning == [100; 8] && self.game.units == [[100; 5]; 8] {
                0
            } else {
                1
            },
        );
        self.button(c, (1156, 11, 108, 37), Pause, "Pause", 0);
        panel(c, (0, 550, W, 170), 0x182937, MIDNIGHT);
        c.rect((0, 550, W, 1), BRASS);
        c.rect((0, 553, W, 1), 0x393b39);
        for x in [413, 1022] {
            c.rect((x, 569, 1, 134), 0x3c4b57);
        }
        self.mini(c);
        if self.selected.len() > 1 {
            self.group_summary(c);
        } else if let Some(e) = self.selected() {
            let title = if e.kind == Siege && e.p == 0 && self.game.players[0].age == 3 {
                "Bagel Bombard".to_string()
            } else {
                label(e.kind).to_string()
            };
            c.text(219, 589, &title, fit(&title, 20, 183, 2), GOLD, 2);
            let status = if e.kind == Relic {
                "Right-click with a monk".to_string()
            } else if e.kind == Post {
                "Right-click with a trader".into()
            } else if e.p == 6 {
                format!("{} remaining", e.hp)
            } else {
                format!("{}   /   {} HP", NAMES[e.p], e.hp)
            };
            c.text(219, 617, &status, fit(&status, 16, 183, 0), SOFT, 0);
            c.rect((219, 630, 183, 5), BORDER);
            c.rect(
                (219, 630, 183 * e.hp / e.max_hp.max(1), 5),
                if e.p < 6 { c.player_color(e.p) } else { SEA },
            );
            let detail = if e.progress < 1. {
                format!("Building   {}%", (e.progress * 100.) as i32)
            } else if e.kind == School {
                format!(
                    "{}    {}",
                    label(e.auto),
                    if e.paused {
                        "Paused".into()
                    } else {
                        format!("{}s", e.auto_left.div_ceil(10))
                    }
                )
            } else if let Some(job) = e.queue.first() {
                format!(
                    "{}   {}s   (+{})",
                    if job.kind == Keep {
                        "Age"
                    } else if !troop(job.kind) {
                        "Tools"
                    } else {
                        label(job.kind)
                    },
                    job.left.div_ceil(10),
                    e.queue.len() - 1
                )
            } else if e.upgraded {
                "Tools upgraded".into()
            } else if e.carrying {
                "Carrying cargo".into()
            } else if e.stun > 0 {
                "Stunned".into()
            } else if e.moving {
                "Marching".into()
            } else {
                String::new()
            };
            c.text(219, 665, &detail, fit(&detail, 15, 183, 1), PAPER, 1);
            if let Some(job) = e.queue.first() {
                c.rect(
                    (
                        219,
                        676,
                        183 - 183 * job.left as i32 / job.total.max(1) as i32,
                        4,
                    ),
                    GOLD,
                )
            }
        } else {
            c.text(219, 596, "Select a unit", 20, GOLD, 2);
            c.text(219, 630, "V    Villagers", 16, SOFT, 0);
            c.text(219, 656, "F    Army", 16, SOFT, 0);
            c.text(219, 682, "H    Town Center", 16, SOFT, 0)
        }
        let school = self.selected().is_some_and(|e| e.kind == School);
        for (i, a) in self.context().into_iter().enumerate() {
            let text = match a {
                Build(k) => label(k).to_string(),
                Train(k) => label(k).to_string(),
                Cancel => "Cancel last".into(),
                Age => match age {
                    1 => "Age II",
                    2 => "Age III",
                    _ => "Max age",
                }
                .into(),
                Tools => "Improve tools".into(),
                More => if self.page2 { "Basic" } else { "More" }.into(),
                Attack => "Attack-move".into(),
                Stop => "Stop".into(),
                Focus => "Town Center".into(),
                Army => "Select army".into(),
                Workers => "All villagers".into(),
                _ => String::new(),
            };
            let r = (425 + i as i32 % 4 * 151, 567 + i as i32 / 4 * 68, 142, 59);
            let cost = match a {
                Build(k) | Train(k) => player_cost(me, k),
                Age => {
                    if age == 1 {
                        [200, 0, 120]
                    } else if age == 2 {
                        [400, 0, 250]
                    } else {
                        [0; 3]
                    }
                }
                Tools => [50, 0, 25],
                _ => [0; 3],
            };
            let selected = self.cursor == Some(a);
            let over = inside(r, self.pos);
            tab(c, r, over, selected, false);
            let preview = match a {
                Build(k) | Train(k) => Some(k),
                Army => Some(Rider),
                Workers => Some(Worker),
                Focus => Some(Keep),
                _ => None,
            };
            let inset = if let Some(k) = preview {
                let id = if k == Siege && me == 0 && age < 3 {
                    900
                } else {
                    sprite(me, k)
                };
                specimen(c, id, (r.0 + 4, r.1 + 8, 42, 45));
                50
            } else {
                25
            };
            c.rect((r.0 + 1, r.1 + 1, 16, 17), MIDNIGHT);
            c.center(r.0 + 9, r.1 + 14, &(i + 1).to_string(), 12, GOLD, 1);
            let available = r.2 - inset - 4;
            c.text(
                r.0 + inset,
                r.1 + 24,
                &text,
                fit(&text, 15, available, 1),
                PAPER,
                1,
            );
            let desc = if school {
                "Free / repeat".into()
            } else if cost != [0; 3] {
                cost.into_iter()
                    .zip(["F", "W", "G"])
                    .filter(|(v, _)| *v > 0)
                    .map(|(v, t)| format!("{}{}", v, t))
                    .collect::<Vec<_>>()
                    .join("   ")
            } else {
                match a {
                    More => "Change page",
                    Cancel => "Refund",
                    Attack => "X",
                    Stop => "Space",
                    Workers => "V",
                    Army => "F",
                    Focus => "H",
                    _ => "",
                }
                .into()
            };
            c.text(
                r.0 + inset,
                r.1 + 45,
                &desc,
                fit(&desc, 14, available, 0),
                SOFT,
                0,
            );
            if over {
                self.hint = match a {
                    Build(k) => format!(
                        "Place a {} with a villager.     F = Food   /   W = Wood   /   G = Gold",
                        label(k)
                    ),
                    Train(_) if school => {
                        "Click the current unit to pause or resume training.".into()
                    }
                    Train(k) => format!(
                        "Train {}     /     F = Food   /   W = Wood   /   G = Gold",
                        label(k)
                    ),
                    _ => text,
                }
            }
            self.controls.push((r, a));
        }
        self.button(
            c,
            (1038, 567, 224, 59),
            Power,
            POWER[self.me],
            if cooldown == 0 { 2 } else { 0 },
        );
        c.center(
            1150,
            653,
            &if cooldown == 0 {
                "R    /    POWER READY".to_string()
            } else {
                format!("Ready in {}s", cooldown.div_ceil(10))
            },
            15,
            GOLD,
            1,
        );
        self.button(c, (1038, 670, 106, 34), Army, "F   Army", 0);
        self.button(c, (1156, 670, 106, 34), Focus, "H   Home", 0);
        let instruction = if self.game.players[self.me].dead {
            "Spectating your allies".into()
        } else if self.until > self.elapsed {
            self.tip.clone()
        } else if let Some(a) = self.cursor {
            match a {
                Build(k) => format!(
                    "Place {} with a left click. Right-click to cancel.",
                    label(k)
                ),
                Power => "Left-click to use your power. Right-click to cancel.".into(),
                _ => "Left-click an attack destination. Right-click to cancel.".into(),
            }
        } else if !self.hint.is_empty() {
            self.hint.clone()
        } else {
            "Drag to select     /     Right-click to order     /     WASD to pan     /     F2 for controls".into()
        };
        let w = Canvas::width(&instruction, 16, 1) + 38;
        c.shade((640 - w / 2, 508, w, 33), INK, 219);
        c.center(640, 530, &instruction, 16, PAPER, 1);
    }
}

#[cfg(test)]
mod integration {
    use super::*;
    fn click(app: &mut App, c: &mut Canvas, action: Action) {
        app.render(c);
        let (x, y, w, h) = app
            .controls
            .iter()
            .find(|(_, a)| *a == action)
            .unwrap_or_else(|| panic!("Control missing: {action:?}"))
            .0;
        app.mouse(x + w / 2, y + h / 2);
        app.down(false);
        app.up();
    }
    #[test]
    fn clan_swatches_are_unique_and_overrides_reach_the_battle() {
        let mut app = App::new();
        let mut c = Canvas::new();
        for me in 0..6 {
            app.key(49 + me);
            assert_eq!(app.swatches, DEFAULT_SWATCHES);
            for color in 0..6 {
                app.action(ArmyColor(color));
                assert_eq!(app.swatches[me], color);
                assert_eq!(app.swatches[color], me);
                let mut sorted = app.swatches;
                sorted.sort_unstable();
                assert_eq!(sorted, DEFAULT_SWATCHES);
            }
        }
        click(&mut app, &mut c, Choose(1));
        click(&mut app, &mut c, ArmyColor(4));
        assert_eq!(app.swatches, [0, 4, 2, 3, 1, 5]);
        click(&mut app, &mut c, DefaultColor);
        assert_eq!(app.swatches, DEFAULT_SWATCHES);
        app.key(67); // Cycle navy to orange.
        assert_eq!(app.swatches[1], 2);
        click(&mut app, &mut c, Choose(0));
        assert_eq!(app.swatches, DEFAULT_SWATCHES);
        click(&mut app, &mut c, ArmyColor(1));
        click(&mut app, &mut c, Start);
        app.render(&mut c);
        assert_eq!(c.player_color(0), 0x183b78);
        assert_eq!(c.player_color(1), 0xa3e635);
        // The player's swatch runs along the bottom of the commander portrait.
        assert_eq!(c.pixels[(50 * W + 15) as usize], 0x183b78);
        assert_eq!(app.me, 0);
        assert_eq!(app.game.players[0].team, 0);
    }
    #[test]
    fn group_health_bar_accounts_for_damage_beyond_the_first_soldier() {
        let mut app = App::new();
        let mut canvas = Canvas::new();
        app.key(13);
        app.key(86);
        app.selected.truncate(2);
        assert_eq!(app.selected.len(), 2);
        let wounded = &mut app.game.entities[app.selected[1] as usize];
        wounded.hp = 1;
        app.group_summary(&mut canvas);
        let row = 632 * W as usize;
        assert_eq!(canvas.pixels[row + 290], canvas.player_color(app.me));
        assert_eq!(canvas.pixels[row + 380], BORDER);
    }
    #[test]
    fn mouse_keyboard_and_simulation() {
        let mut app = App::new();
        let mut c = Canvas::new();
        click(&mut app, &mut c, Choose(1));
        click(&mut app, &mut c, Format(1));
        click(&mut app, &mut c, Start);
        assert_eq!((app.me, app.mode, app.page), (1, 1, Page::Play));
        assert_eq!(app.selected().unwrap().kind, Keep);
        app.key(49);
        assert_eq!(app.selected().unwrap().queue.len(), 1);
        app.key(46);
        assert!(app.selected().unwrap().queue.is_empty());
        app.key(86);
        assert_eq!(app.selected().unwrap().kind, Worker);
        let workers = app.selected.clone();
        app.key(49);
        assert_eq!(app.cursor, Some(Build(House)));
        app.key(27);
        assert_eq!(app.page, Page::Play);
        app.render(&mut c);
        app.mouse(10, 70);
        app.down(false);
        app.mouse(1270, 545);
        app.up();
        assert!(workers.iter().all(|id| app.selected.contains(id)));
        // Issue a ground order beyond the starting villagers at normal zoom.
        assert_eq!(app.zoom, 1.);
        let target = (app.cam.0 + 5.5, app.cam.1 + 4.5);
        let (x, y) = app.project(target.0, target.1);
        app.mouse(x, y);
        assert_eq!(app.hit(), None);
        app.down(true);
        assert_eq!(app.mark.map(|(x, y, ..)| (x, y)), Some(target));
        app.update(0.2);
        assert_eq!(app.game.tick, 2);
        app.inactive();
        app.update(1.0);
        assert_eq!(app.game.tick, 2);
        app.key(113);
        app.render(&mut c);
        app.key(27);
        assert_eq!(app.page, Page::Pause);
        app.key(27);
        assert_eq!(app.page, Page::Play);
    }
    #[test]
    fn dev_changes_are_staged_and_session_local() {
        let mut a = App::new();
        let mut c = Canvas::new();
        a.key(13);
        a.key(86);
        a.key(112);
        assert_eq!(a.scope, 0);
        click(&mut a, &mut c, Tune(2, 5));
        a.key(27);
        assert_eq!(a.game.units[0][2], 100);
        a.key(112);
        click(&mut a, &mut c, Scope(4));
        click(&mut a, &mut c, Tune(0, -5));
        click(&mut a, &mut c, Scope(8));
        click(&mut a, &mut c, Tune(6, 5));
        assert_eq!(a.game.tuning[6], 100);
        click(&mut a, &mut c, Apply);
        assert_eq!(a.game.units[4][0], 95);
        assert_eq!(a.game.units[0][0], 100);
        assert_eq!(a.game.tuning[6], 105);
        a.key(27);
        click(&mut a, &mut c, Home);
        a.key(13);
        assert_eq!(a.game.units[4][0], 95);
        assert_eq!(a.game.tuning[6], 105);
        a.key(112);
        click(&mut a, &mut c, Reset);
        a.key(13);
        assert_eq!(a.game.units, [[100; 5]; 8]);
        assert_eq!(a.game.tuning, [100; 8]);
    }
}
