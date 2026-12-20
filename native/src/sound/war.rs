// Stereo battle layer. The six lanes share the same PCM bank and intervals as
// soundscape.js. A burst writes one command per family, irrespective of size.
use super::{mix::RATE, Controls, Relaxed};
const BANK: &[u8; 21 * RATE * 2] = include_bytes!("../../../public/audio/war.pcm");
const COMPANY: usize = 5;
// Source offset and duration (seconds), cooldown (ms), gain.
const LANES: [(usize, usize, usize, f32); 6] = [
    (0, 1, 310, 0.65),
    (3, 1, 420, 0.46),
    (6, 1, 500, 0.62),
    (9, 1, 820, 0.53),
    (12, 1, 760, 0.46),
    (15, 2, 3000, 0.34),
];

#[derive(Default, Clone, Copy)]
struct Take {
    pos: usize,
    end: usize,
    levels: [f32; 2],
}
impl Take {
    fn sample(&mut self, into: &mut [f32; 2], amount: f32) {
        if self.pos >= self.end {
            return;
        }
        let v = super::mix::sample(BANK, self.pos) * amount;
        self.pos += 1;
        into[0] += v * self.levels[0];
        into[1] += v * self.levels[1];
    }
}
#[derive(Default, Clone, Copy)]
struct Lane {
    current: Take,
    tail: Take,
    fade: f32,
    ready: usize,
    next: usize,
}
#[derive(Default)]
pub(super) struct Field {
    lanes: [Lane; 6],
    now: usize,
    group_until: usize,
    group_size: usize,
    crowd_gain: f32,
}
impl Field {
    fn trigger(&mut self, i: usize, pan: f32) {
        let lane = &mut self.lanes[i];
        if self.now < lane.ready {
            return;
        }
        let (first, duration, ms, trim) = LANES[i];
        let start = (first + lane.next * duration) * RATE;
        let angle = (pan.clamp(-0.8, 0.8) + 1.) * std::f32::consts::FRAC_PI_4;
        lane.tail = lane.current;
        lane.fade = 1.;
        lane.current = Take {
            pos: start,
            end: start + duration * RATE,
            levels: [trim * angle.cos(), trim * angle.sin()],
        };
        lane.ready = self.now + ms * RATE / 1000;
        lane.next = (lane.next + 1) % 3;
    }
    pub(super) fn begin(&mut self, c: &Controls, voices: bool) -> bool {
        let mut combat = false;
        for (i, command) in c.weapons.iter().enumerate() {
            let packed = command.swap(0, Relaxed);
            if packed == 0 {
                continue;
            }
            if self.now >= self.group_until {
                self.group_size = 0;
                self.group_until = self.now + 3 * RATE / 4;
            }
            combat = true;
            let pan = ((packed & 255) as f32 - 128.) / 127.;
            self.trigger(i, pan);
            self.group_size += (packed >> 8) as usize;
            if self.group_size >= 3 && voices {
                self.trigger(COMPANY, pan * 0.5);
            }
        }
        combat
    }
    pub(super) fn sample(&mut self, voices: bool, speaking: bool) -> [f32; 2] {
        self.now += 1;
        let mut mix = [0.; 2];
        let target = if !voices {
            0.
        } else if speaking {
            0.25
        } else {
            1.
        };
        self.crowd_gain += (target - self.crowd_gain).clamp(-0.005, 0.002);
        for (i, lane) in self.lanes.iter_mut().enumerate() {
            let volume = if i == COMPANY {
                self.crowd_gain
            } else if speaking {
                0.67
            } else {
                1.
            };
            lane.current.sample(&mut mix, volume);
            if lane.fade > 0. {
                lane.tail.sample(&mut mix, volume * lane.fade);
                lane.fade = (lane.fade - 1. / (RATE as f32 * 0.012)).max(0.);
            }
        }
        mix
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::sound::mix::Mixer;
    #[test]
    fn left_then_right_and_never_an_army_for_one() {
        let c = Controls::new();
        c.music.store(false, Relaxed);
        let mut m = Mixer::new();
        let mut out = vec![0; RATE * 2];
        for left in [true, false] {
            c.weapons[0].store(256 + if left { 32 } else { 224 }, Relaxed);
            m.render_stereo(&c, &mut out);
            let mut power = [0i64; 2];
            for (i, s) in out.iter().enumerate() {
                power[i % 2] += i64::from(*s).pow(2);
            }
            if left {
                assert!(power[0] > power[1] * 3)
            } else {
                assert!(power[1] > power[0] * 3)
            }
        }
        let mut field = Field::default();
        c.weapons[0].store(256 + 128, Relaxed);
        field.begin(&c, true);
        assert_eq!(field.lanes[COMPANY].ready, 0);
        c.weapons[1].store(512 + 128, Relaxed);
        field.begin(&c, false);
        assert_eq!(field.lanes[COMPANY].ready, 0);
        c.weapons[1].store(512 + 128, Relaxed);
        field.begin(&c, true);
        assert_eq!(field.lanes[COMPANY].ready, 3 * RATE);
    }
}
