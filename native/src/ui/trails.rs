// Orders are rendered from simulation state. No screen-space click history, so
// completing a task or changing the selection always removes stale waypoints.
use super::*;
use crate::sim::Waypoint;

type Point = (f32, f32);
const MOVE: u32 = 0xffdf94;
const WORK: u32 = 0x96f5dd;
const ATTACK: u32 = 0xff8878;

fn ink(pt: &Waypoint) -> u32 {
    if pt.hostile {
        ATTACK
    } else if pt.work {
        WORK
    } else {
        MOVE
    }
}

// Clip long cross-map routes to the viewport before drawing dashes. Use the
// unclipped segment to set the phase so the pattern sticks to the ground.
fn path(c: &mut Canvas, a: Point, b: Point, tone: u32, queued: bool, phase: f32) {
    let dx = b.0 - a.0;
    let dy = b.1 - a.1;
    let len = dx.hypot(dy);
    if len < 6. {
        return;
    }
    let (ux, uy) = (dx / len, dy / len);
    let (mut start, mut end) = (0f32, len - 4.);
    for (pos, d, lo, hi) in [
        (a.0, ux, -8., W as f32 + 8.),
        (a.1, uy, TOP as f32 - 9., H as f32 + 9.),
    ] {
        if d.abs() < 0.00001 {
            if pos < lo || pos > hi {
                return;
            }
        } else {
            let (l, r) = ((lo - pos) / d, (hi - pos) / d);
            start = start.max(l.min(r));
            end = end.min(l.max(r));
        }
    }
    if start >= end {
        return;
    }
    let step = if queued { 10. } else { 13. };
    let dash = if queued { 2.5 } else { 6. };
    let pos = |n: f32| ((a.0 + n * ux).round() as i32, (a.1 + n * uy).round() as i32);
    let mut at = start - (start - phase).rem_euclid(step);
    while at <= end {
        let (x, y) = pos(at);
        let (u, v) = pos((at + dash).min(end));
        for off in [(-1, 0), (1, 0), (0, 1), (0, -1)] {
            c.line((x + off.0, y + off.1), (u + off.0, v + off.1), 0x463929);
        }
        c.line((x, y), (u, v), tone);
        at += step;
    }
}

fn marker(c: &mut Canvas, pos: Point, pt: &Waypoint, index: Option<usize>) {
    let (x, y) = (pos.0.round() as i32, pos.1.round() as i32);
    if !(-18..W + 18).contains(&x) || !(48..580).contains(&y) {
        return;
    }
    let color = ink(pt);
    // Flag for rally, chevron for attack and a numbered pin for multi-stop
    // routes. Shape and hue both convey the order.
    c.oval(x, y, 7, 4, INK, 216, false);
    c.oval(x, y, 5, 3, color, 256, true);
    if pt.rally {
        c.rect((x - 1, y - 25, 3, 25), INK);
        c.line((x, y - 25), (x, y - 1), PAPER);
        for h in 0..12 {
            let w = 15 - (6i32 - h).abs();
            c.rect((x + 1, y - 25 + h, w + 1, 1), INK);
            if h != 0 && h != 11 {
                c.rect((x + 1, y - 25 + h, w - 1, 1), color)
            }
        }
        return;
    }
    if pt.hostile {
        for sign in [-1, 1] {
            c.line((x + sign * 6, y - 11), (x, y - 6), INK);
            c.line((x + sign * 6, y - 12), (x, y - 7), color);
        }
    }
    if let Some(n) = index {
        let mid = y - if pt.hostile { 23 } else { 14 };
        c.oval(x, mid, 10, 10, INK, 243, false);
        c.center(x, mid + 4, &n.to_string(), 12, color, 1);
    }
}

impl App {
    fn visible_stop(&self, pt: &Waypoint) -> Option<Point> {
        if let Some(id) = pt.target {
            let target = self.game.entities.get(id as usize)?;
            if !self.visible(target) {
                return None;
            }
            // A rally to a resource is fixed at the site, never a tracker.
            if !pt.rally {
                return Some(self.world_position(target));
            }
        }
        Some((pt.x, pt.y))
    }

    pub(super) fn draw_orders(&self, c: &mut Canvas) {
        if self.selected.is_empty() || matches!(self.cursor, Some(Build(_) | Power)) {
            return;
        }
        // A formation gets one example route instead of a mesh of 200
        // near-identical trails. Keep visibly different work targets distinct.
        let mut shown = Vec::with_capacity(4);
        let mut pins = Vec::new();
        for &id in &self.selected {
            let Some(e) = self.game.entities.get(id as usize) else {
                continue;
            };
            if e.p != self.me || e.hp <= 0 || e.sheltered {
                continue;
            }
            let orders = self.game.waypoints(id);
            let Some(first) = orders.first() else {
                continue;
            };
            let Some(last) = orders.last() else { continue };
            let key = (
                first.target,
                first.hostile,
                first.work,
                last.target,
                last.hostile,
                orders.len(),
            );
            if shown.contains(&key) {
                continue;
            }
            let (x, y) = self.world_position(e);
            let mut from = self.project_f32(x, y);
            let mut drew = false;
            for (j, pt) in orders.iter().enumerate() {
                // Never connect through a live target lost to the fog.
                let Some((a, b)) = self.visible_stop(pt) else {
                    break;
                };
                let to = self.project_f32(a, b);
                path(c, from, to, ink(pt), j > 0, self.elapsed * 9.);
                pins.push((to, *pt, (orders.len() > 1).then_some(j + 1)));
                from = to;
                drew = true;
            }
            if drew {
                shown.push(key);
            }
            if shown.len() == 4 {
                break;
            }
        }
        for (p, pt, n) in pins {
            marker(c, p, &pt, n)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn selection_draws_queued_waypoints_and_hides_lost_targets() {
        let mut app = App::new();
        app.start();
        let me = app.me;
        app.cam = (40., 40.);
        app.seen.fill(2);
        let id = app.game.spawn(me, Scout, 38., 40.) as u32;
        let enemy = app.game.spawn(1, Worker, 42., 40.) as u32;
        app.selected = vec![id];
        app.command_at((40., 38.), None);
        app.held[16] = true;
        app.command_at((42., 40.), Some(enemy));
        let order = app.game.waypoints(id);
        assert_eq!(order.len(), 2);
        assert!(order[1].hostile);
        let mut c = Canvas::new();
        app.draw_orders(&mut c);
        assert!(c.pixels.contains(&ATTACK));
        assert!(c.pixels.contains(&MOVE));
        assert_eq!(app.game.waypoints(id), order);
        app.seen.fill(0);
        c.pixels.fill(0);
        app.draw_orders(&mut c);
        assert!(!c.pixels.contains(&ATTACK));
        app.action(Stop);
        assert!(app.game.waypoints(id).is_empty());
    }

    #[test]
    fn minimap_cancel_never_places_and_a_selected_school_can_rally() {
        let mut app = App::new();
        app.start();
        app.seen.fill(2);
        app.select_group(true);
        app.action(Build(Tower));
        let before = (app.game.players[app.me].wood, app.game.entities.len());
        app.mouse(105, 634);
        app.down(true);
        assert_eq!(app.cursor, None);
        assert_eq!(
            before,
            (app.game.players[app.me].wood, app.game.entities.len())
        );
        let site = app.game.spawn(app.me, Barracks, 32., 32.) as u32;
        app.selected = vec![site];
        app.down(true);
        assert!(app.game.waypoints(site)[0].rally);
        app.command_at((32., 32.), Some(site));
        assert!(app.game.waypoints(site).is_empty());
    }
}
