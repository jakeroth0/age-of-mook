// Original cues matching public/game/clansound.js. Build the palette once,
// before waveOut starts. The playback loop only reads completed waveforms.
use super::{mix::RATE, Cue, POWERS};
use std::{f32::consts::TAU, sync::OnceLock};
use Cue::*;

const HZ: f32 = RATE as f32;
const NOTES: [f32; 8] = [392., 493.88, 587.33, 739.99, 659.26, 587.33, 493.88, 440.];
const COUNT: usize = FrostRune as usize + 1;
const _: () = assert!(COUNT <= u32::BITS as usize);

struct Clip {
    takes: Vec<Vec<f32>>,
    gap: usize,
}
fn palette() -> &'static [Clip; COUNT] {
    static CLIPS: OnceLock<[Clip; COUNT]> = OnceLock::new();
    CLIPS.get_or_init(|| {
        let mut bank = std::array::from_fn(|_| Clip {
            takes: vec![],
            gap: 0,
        });
        for cue in POWERS.into_iter().chain([
            Drive, Charge, Pumpjack, Cookie, Glasses, Note, Tony, Titan, Faultfire, EmberRune,
            GroveRune, FrostRune,
        ]) {
            let clip = &mut bank[cue as usize];
            if cue == Note {
                for hz in NOTES {
                    let mut key = Synth::new(0.42);
                    key.piano(0., hz, 0.058, 0.41);
                    clip.takes.push(key.pcm);
                }
            } else {
                clip.takes.push(render(cue));
            }
            clip.gap = match cue {
                Tony => 24 * RATE / 10,
                Cookie | Charge | Drive => 9 * RATE / 10,
                _ => clip.takes[0].len(),
            };
        }
        bank
    })
}

pub(super) struct Player {
    clips: &'static [Clip; COUNT],
    playing: [&'static [f32]; COUNT],
    ready: [u64; COUNT],
    now: u64,
    active: u32,
    note: usize,
    gain: f32,
}
impl Player {
    pub fn new() -> Self {
        Self {
            clips: palette(),
            playing: [&[]; COUNT],
            ready: [0; COUNT],
            now: 0,
            active: 0,
            note: 0,
            gain: 1.,
        }
    }
    pub fn trigger(&mut self, mut mask: u32) {
        while mask != 0 {
            let i = mask.trailing_zeros() as usize;
            mask &= mask - 1;
            if i >= COUNT || self.now < self.ready[i] {
                continue;
            }
            let clip = &self.clips[i];
            let take = if i == Note as usize {
                let result = self.note;
                self.note = (self.note + 1) % NOTES.len();
                result
            } else {
                0
            };
            self.playing[i] = &clip.takes[take];
            self.ready[i] = self.now + clip.gap as u64;
            self.active |= 1 << i;
        }
    }
    pub fn sample(&mut self, speaking: bool) -> f32 {
        self.now += 1;
        // Keep every spoken order audible, including a response already
        // underway when a batched volley arrives.
        let target = if speaking { 0.54 } else { 1. };
        self.gain += (target - self.gain).clamp(-0.003, 0.0003);
        let mut mask = self.active;
        if mask == 0 {
            return 0.;
        }
        let mut sum = 0.;
        while mask != 0 {
            let i = mask.trailing_zeros() as usize;
            mask &= mask - 1;
            let track = &mut self.playing[i];
            sum += track[0];
            *track = &track[1..];
            if track.is_empty() {
                self.active &= !(1 << i);
            }
        }
        0.19 * self.gain * (sum / 0.19).tanh()
    }
}

struct Synth {
    pcm: Vec<f32>,
    seed: u32,
}
impl Synth {
    fn new(seconds: f32) -> Self {
        Self {
            pcm: vec![0.; (seconds * HZ).ceil() as usize],
            seed: 197131,
        }
    }
    fn voice(
        &mut self,
        at: f32,
        len: f32,
        amp: f32,
        envelope: [f32; 3],
        mut wave: impl FnMut(f32, f32) -> f32,
    ) {
        let start = (at * HZ).round() as usize;
        let n = self
            .pcm
            .len()
            .saturating_sub(start)
            .min((len * HZ) as usize);
        let [attack, decay, release] = envelope;
        for i in 0..n {
            let t = i as f32 / HZ;
            let u = i as f32 / n as f32;
            let fade = (1.0_f32)
                .min(t / attack)
                .min((n - 1 - i) as f32 / (HZ * release));
            self.pcm[start + i] += amp * fade * (-decay * u).exp() * wave(t, u);
        }
    }
    // Per-effect noise stays isolated from gameplay and from the music.
    fn noise(&mut self) -> impl FnMut() -> f32 {
        self.seed = self.seed.wrapping_add(1);
        let mut state = self.seed;
        move || {
            state = state.wrapping_mul(1664525).wrapping_add(1013904223);
            state as i32 as f32 / 2147483648.
        }
    }
    fn burst(&mut self, at: f32, len: f32, amp: f32, sweep: [f32; 2], attack: f32, decay: f32) {
        let [from, to] = sweep;
        let mut noise = self.noise();
        let (mut a, mut b) = (0., 0.);
        self.voice(
            at,
            len,
            amp,
            [attack, decay, 0.08_f32.min(len * 0.32)],
            |_, u| {
                let f = TAU * (from + (to - from) * u) / HZ;
                let v = 0.24 * noise() + 1.78 * f.cos() * a - 0.7921 * b;
                let y = v - b;
                b = a;
                a = v;
                y
            },
        )
    }
    fn tone(&mut self, at: f32, len: f32, amp: f32, from: f32, to: f32, decay: f32) {
        self.voice(at, len, amp, [0.003, decay, 0.04], |t, u| {
            (TAU * t * (from + (to - from) * u * 0.5)).sin()
        });
    }
    fn piano(&mut self, at: f32, hz: f32, amp: f32, len: f32) {
        self.voice(at, len, amp, [0.0028, 3.6, 0.09], |t, u| {
            let p = TAU * t * hz;
            0.66 * p.sin()
                + 0.31 * (p * 1.002).sin()
                + (0.44 * (p * 2.003).sin() + 0.18 * (p * 3.01).sin()) * (-3. * u).exp()
                + 0.12 * (p * 5.04).sin() * (-9. * u).exp()
        });
        self.burst(at, 0.024, amp * 0.34, [2500., 720.], 0.001, 4.);
    }
    fn horn(&mut self, at: f32, hz: f32, len: f32, amp: f32) {
        self.voice(
            at,
            len,
            amp,
            [0.022, 0.3, 0.1_f32.min(len * 0.33)],
            |t, u| {
                let p =
                    TAU * t * hz - 0.95 * (1. - (-t * 85.).exp()) + 0.065 * (TAU * 5. * t).sin();
                p.sin()
                    + (0.48 * (2. * p).sin() + 0.27 * (3. * p).sin() + 0.17 * (4. * p).sin())
                        * (1. - 0.5 * u)
            },
        )
    }
}

fn render(cue: Cue) -> Vec<f32> {
    let mut s = Synth::new(match cue {
        Burp => 1.03,
        Hook => 1.35,
        Blitz => 1.47,
        Chord => 1.58,
        Shutter => 0.91,
        Coconut => 1.24,
        Fore => 1.46,
        Drive => 0.55,
        Charge => 0.58,
        Pumpjack => 1.05,
        Cookie => 0.33,
        Glasses => 0.95,
        Tony => 0.45,
        Titan => 1.13,
        Faultfire => 1.52,
        EmberRune | FrostRune | GroveRune => 1.18,
        Note => unreachable!(),
    });
    let mut noise = s.noise();
    match cue {
        Burp => {
            // A microcontroller boot sequence, then the culprit.
            for i in 0..4 {
                let f = 1.33_f32.powi(i);
                s.tone(i as f32 * 0.032, 0.064, 0.048, 470. * f, 580. * f, 2.);
            }
            s.burst(0.118, 0.21, 0.13, [230., 80.], 0.001, 2.);
            let mut p: f32 = 0.;
            s.voice(0.112, 0.89, 0.146, [0.02, 0.24, 0.18], |t, u| {
                let hz = 54.
                    + 57. * (1. - u).powi(2)
                    + 17. * (9. * t).sin()
                    + 8. * (43. * t).sin()
                    + 5. * (137. * t).sin();
                p += TAU * hz / HZ;
                let vowel =
                    p.sin() + 0.62 * (2. * p).sin() + 0.45 * (4. * p).sin() + 0.18 * (7. * p).sin();
                (1.5 * vowel + 0.13 * noise()).tanh()
                    * (0.84 + 0.16 * (94. * t + 2. * (22. * t).sin()).sin())
            });
            s.burst(0.14, 0.76, 0.095, [720., 175.], 0.026, 0.7);
        }
        Hook => {
            s.burst(0., 0.4, 0.105, [430., 3400.], 0.055, 1.);
            for i in 0..11 {
                let k = i as f32;
                s.burst(
                    0.015 + k * 0.013 + k * k * 0.0018,
                    0.025,
                    0.09,
                    [4150. - k * 130., 1100.],
                    0.001,
                    3.,
                );
            }
            s.horn(0.23, 293.66, 0.155, 0.066);
            s.horn(0.404, 392., 0.149, 0.073);
            s.horn(0.581, 523.25, 0.64, 0.071);
            s.horn(0.6, 392., 0.63, 0.034);
        }
        Blitz => {
            s.burst(0., 1.46, 0.108, [420., 880.], 0.22, 0.75);
            s.burst(0.05, 1.25, 0.06, [1650., 2300.], 0.28, 0.9);
            for i in 0..12 {
                let f = 350. + noise() * 138.;
                s.voice(
                    0.04 + i as f32 * 0.015,
                    1.15,
                    0.009,
                    [0.19, 0.32, 0.45],
                    |t, u| {
                        (TAU * f * t * (1.32 - 0.32 * u) + 2. * (18. * t + i as f32).sin()).sin()
                    },
                );
                s.burst(
                    0.45 + i as f32 * 0.072,
                    0.058,
                    0.066,
                    [1850., 670.],
                    0.001,
                    3.,
                );
            }
            for (at, len) in [(0.046, 0.19), (0.302, 0.43)] {
                s.voice(at, len, 0.041, [0.011, 0.3, 0.056], |t, u| {
                    (TAU * (1810. - 90. * u) * t + 1.5 * (147. * t).sin()).sin()
                        * (0.8 + 0.2 * (274. * t).sin())
                });
            }
        }
        Chord => {
            for (i, hz) in [261.63, 329.63, 392., 493.88, 587.33, 783.99]
                .into_iter()
                .enumerate()
            {
                s.piano(i as f32 * 0.093, hz, 0.081, 1.1);
            }
            s.piano(0.486, 130.81, 0.066, 1.03);
        }
        Shutter => {
            for (at, f) in [(0., 1550.), (0.046, 3700.), (0.138, 980.)] {
                s.burst(at, 0.054, 0.16, [f, 410.], 0.001, 3.);
                s.tone(at, 0.043, 0.08, f * 0.36, 95., 3.);
            }
            s.burst(0.14, 0.51, 0.102, [5600., 380.], 0.136, 0.6);
            for i in 0..4 {
                let hz = 780. * 1.26_f32.powi(i);
                s.tone(0.215 + i as f32 * 0.073, 0.42, 0.041, hz, hz, 2.);
            }
        }
        Coconut => {
            for at in [0., 0.24, 0.453, 0.645, 0.816] {
                for (delay, hz) in [(0., 383.), (0.072, 536.)] {
                    let t = at + delay;
                    s.burst(t, 0.033, 0.126, [3150., 720.], 0.001, 3.6);
                    s.tone(t, 0.111, 0.112, hz, hz * 0.92, 4.1);
                    s.tone(t, 0.072, 0.056, hz * 2.34, hz * 2.25, 4.7);
                }
            }
            s.horn(0.25, 329.63, 0.139, 0.054);
            s.horn(0.465, 493.88, 0.124, 0.061);
            s.horn(0.653, 659.26, 0.485, 0.067);
            s.tone(0.865, 0.372, 0.026, 987.77, 987.77, 2.);
        }
        Fore | Drive => {
            // A rushing downswing, a bright club strike, and the ball in flight.
            s.burst(0., 0.15, 0.10, [440., 5400.], 0.112, 0.2);
            s.burst(0.123, 0.049, 0.18, [6900., 1140.], 0.001, 3.2);
            s.tone(0.125, 0.105, 0.12, 419., 173., 4.4);
            s.tone(0.125, 0.21, 0.08, 2280., 2160., 3.8);
            s.tone(0.156, 0.36, 0.036, 1480., 630., 2.1);
            if cue == Fore {
                // A three-note bugle call above the scattered landings.
                for (t, hz, len) in [
                    (0.24, 392., 0.17),
                    (0.43, 523.25, 0.18),
                    (0.64, 659.26, 0.64),
                ] {
                    s.horn(t, hz, len, 0.085);
                }
                for t in [0.52, 0.67, 0.75, 0.86, 1.01, 1.18] {
                    s.burst(t, 0.075, 0.11, [970., 124.], 0.002, 3.);
                }
            }
        }
        Charge => {
            for at in [0., 0.081, 0.193, 0.252, 0.386] {
                s.burst(at, 0.119, 0.113, [440., 120.], 0.001, 3.);
                s.tone(at, 0.1, 0.087, 140., 61., 3.);
            }
            s.horn(0.055, 220., 0.149, 0.039);
            s.horn(0.225, 329.63, 0.331, 0.051);
        }
        Pumpjack => {
            s.burst(0., 0.4, 0.072, [310., 680.], 0.12, 0.3);
            s.tone(0.05, 0.32, 0.054, 79., 116., 0.7);
            for at in [0.36, 0.86] {
                s.burst(at, 0.072, 0.13, [1780., 210.], 0.001, 3.);
                s.tone(at, 0.16, 0.1, 166., 59., 3.7);
                s.tone(at + 0.014, 0.14, 0.043, 792., 648., 4.);
            }
            s.burst(0.4, 0.43, 0.079, [1260., 240.], 0.052, 0.3);
            s.tone(0.46, 0.41, 0.052, 108., 56., 0.7);
        }
        Cookie => {
            for at in [0., 0.022, 0.055, 0.108, 0.143, 0.204] {
                s.burst(
                    at,
                    0.073,
                    0.107,
                    [2800. + noise() * 1600., 810.],
                    0.001,
                    3.5,
                );
                s.burst(at, 0.063, 0.079, [640., 160.], 0.001, 3.);
            }
        }
        Glasses => {
            for (i, hz) in [659.26, 987.77, 1318.51, 1975.53].into_iter().enumerate() {
                let at = i as f32 * 0.082;
                s.tone(at, 0.67, 0.051, hz, hz, 3.8);
                s.tone(at, 0.31, 0.022, hz * 2.67, hz * 2.69, 4.);
            }
        }
        Tony => {
            for (at, len, hz) in [(0., 0.136, 976.), (0.208, 0.191, 897.)] {
                let mut p: f32 = 0.;
                s.voice(at, len, 0.071, [0.007, 0.56, 0.041], |t, u| {
                    let bend = 0.94 + 0.35 * (TAU * 0.5 * (u * 1.92).min(1.)).sin() - 0.45 * u;
                    p += TAU * hz * (bend + 0.04 * (164. * t).sin() + 0.055 * noise()) / HZ;
                    (p.sin() + 0.58 * (2. * p).sin() + 0.33 * (3. * p).sin()).tanh()
                        * (0.84 + 0.16 * (226. * t).sin())
                });
                s.burst(at, len, 0.064, [2900., 680.], 0.004, 1.6);
            }
        }
        Faultfire => {
            let mut p: f32 = 0.;
            s.voice(0., 1.46, 0.103, [0.093, 0.47, 0.32], |t, u| {
                p += TAU * (45. + 92. * (3.8 * u).sin().max(0.) + 9. * (39. * t).sin()) / HZ;
                (p.sin() + 0.58 * (2.08 * p).sin() + 0.44 * (3.06 * p).sin()).tanh()
                    * (0.8 + 0.2 * (63. * t).sin())
            });
            s.burst(0.23, 1.23, 0.124, [1950., 110.], 0.07, 1.4);
            s.tone(0.32, 1.18, 0.105, 110., 33., 2.);
        }
        EmberRune => {
            s.burst(0., 0.63, 0.1, [2460., 165.], 0.05, 1.6);
            for (i, hz) in [659., 494., 330., 165.].into_iter().enumerate() {
                s.tone(i as f32 * 0.049, 0.93, 0.076, hz, hz * 0.97, 3.);
            }
        }
        GroveRune => {
            for (i, hz) in [293.66, 440., 554.37, 659.26].into_iter().enumerate() {
                s.piano(i as f32 * 0.087, hz, 0.067, 0.89);
            }
        }
        FrostRune => {
            for (i, hz) in [880., 1318.51, 1760., 1244.51].into_iter().enumerate() {
                s.tone(i as f32 * 0.061, 0.97, 0.056, hz, hz, 3.);
            }
            s.burst(0., 0.48, 0.055, [520., 3500.], 0.015, 1.9);
        }
        Titan => {
            let mut p: f32 = 0.;
            s.voice(0., 1.08, 0.081, [0.061, 0.44, 0.29], |t, u| {
                p += TAU
                    * (56. + 39. * (1. - u).powi(2) + 6. * (32. * t).sin() + 3. * (73. * t).sin())
                    / HZ;
                (p.sin() + 0.61 * (p * 2.03).sin() + 0.39 * (p * 3.09).sin())
                    * (0.79 + 0.21 * (62. * t).sin())
            });
            s.burst(0., 1.12, 0.088, [376., 84.], 0.06, 0.98);
            for at in [0., 0.096, 0.233, 0.47, 0.521, 0.754, 0.94] {
                s.burst(at, 0.13, 0.066, [1040. + noise() * 280., 163.], 0.001, 3.);
                s.tone(at, 0.15, 0.06, 175., 51., 3.4);
            }
        }
        Note => unreachable!(),
    }
    s.pcm
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::sim::{Game, Kind, Strike, Variant};
    use crate::sound::{mix::Mixer, Controls, Relaxed, Sound};

    // No OS audio device in these tests, even on Windows.
    fn local() -> Sound {
        Sound {
            music: false,
            voices: true,
            shared: std::sync::Arc::new(Controls::new()),
            #[cfg(windows)]
            worker: None,
        }
    }
    #[test]
    fn clan_palette_is_audible_bounded_and_fades_to_silence() {
        for clip in palette() {
            assert!(!clip.takes.is_empty());
            for pcm in &clip.takes {
                assert!(pcm.iter().all(|v| v.abs() < 0.7));
                assert!(pcm.iter().any(|v| v.abs() > 0.03));
                assert_eq!(pcm[0], 0.);
                assert_eq!(pcm.last(), Some(&0.));
                assert!(clip.gap >= pcm.len());
            }
        }
        let mut player = Player::new();
        player.trigger(u32::MAX);
        for _ in 0..RATE * 2 {
            assert!(player.sample(false).abs() <= 0.19);
        }
        assert_eq!(player.active, 0);
    }

    #[test]
    fn distinct_magic_schools_and_faultfire_reach_the_mixer() {
        let audio = local();
        for id in 0..6 {
            audio.spell(id);
        }
        audio.monster();
        let cues = [Faultfire, EmberRune, GroveRune, FrostRune];
        let mask = cues.iter().fold(0u32, |mask, cue| mask | (1 << *cue as u8));
        assert_eq!(audio.shared.signals.swap(0, Relaxed), mask);
        let mut player = Player::new();
        player.trigger(mask);
        assert_eq!(player.active, mask);
    }

    #[test]
    fn seven_distinct_power_cues_and_two_age_two_unlocks() {
        let mut sound = local();
        sound.shared.music.store(false, Relaxed);
        let mut mix = Mixer::new();
        let mut clips = vec![];
        for p in 0..POWERS.len() {
            sound.power(p);
            let mut clip = vec![0i16; RATE * 2];
            mix.render(&sound.shared, &mut clip);
            assert!(clip.iter().any(|n| n.abs() > 1000));
            assert!(!clips.contains(&clip));
            clips.push(clip);
        }
        sound.age(1, 2);
        sound.age(3, 2);
        assert_eq!(
            sound.shared.signals.swap(0, Relaxed),
            (1 << Pumpjack as u8) | (1 << Glasses as u8)
        );
        sound.age(1, 3);
        sound.age(5, 2);
        assert_eq!(sound.shared.signals.load(Relaxed), 0);
        assert_eq!(sound.shared.cues.load(Relaxed), 1);
    }

    #[test]
    fn tony_never_interrupts_a_reply_and_volley_cues_are_rate_limited() {
        let mut sound = local();
        sound.shared.music.store(false, Relaxed);
        sound.salute(4, Kind::Scout);
        assert_eq!(sound.shared.signals.load(Relaxed), 0);
        sound.salute(5, Kind::Scout);
        sound.voice(Kind::Scout as usize, 0);
        let mut mix = Mixer::new();
        let mut speaking = vec![0i16; RATE];
        mix.render(&sound.shared, &mut speaking);
        let mut reference = Mixer::new();
        let mut plain = vec![0i16; RATE];
        sound.voice(Kind::Scout as usize, 0);
        reference.render(&sound.shared, &mut plain);
        assert_ne!(speaking, plain);
        assert_eq!(speaking[RATE / 2..], plain[RATE / 2..]);
        let mut p = Player::new();
        for i in 0..NOTES.len() {
            for _ in 0..200 {
                p.trigger(1 << Note as u8);
            }
            assert_eq!(p.note, (i + 1) % NOTES.len());
            for _ in 0..RATE / 2 {
                p.sample(false);
            }
        }
    }

    #[test]
    fn only_fresh_local_normal_weapons_emit_cues() {
        let sound = local();
        let mut g = Game::new(3, 0);
        g.tick = 4;
        let mut shot = Strike {
            tick: g.tick,
            shooter: 0,
            player: 3,
            weapon: Kind::Archer,
            variant: None,
            victim: Kind::Spear,
            from: (12., 12.),
            to: (15., 15.),
            charged: false,
            lethal: false,
            catapult: false,
        };
        g.strikes.push_back(shot);
        sound.weapons_at(&g, 3, (62., 61.), 1.);
        assert_eq!(sound.shared.weapons[1].load(Relaxed), 0, "off camera");
        assert_eq!(sound.shared.signals.load(Relaxed), 0);
        // At y=582 this shot falls in the strip exposed by the compact HUD.
        sound.weapons_at(&g, 3, (4., 4.), 1.);
        assert_ne!(sound.shared.weapons[1].swap(0, Relaxed), 0);
        assert_eq!(sound.shared.signals.swap(0, Relaxed), 1 << Note as u8);
        let cam = (12., 12.);
        for e in &mut g.entities {
            if e.p == 5 {
                e.x = 62.;
                e.y = 61.;
            }
        }
        assert!(!g.point_in_sight(5, 12., 12.));
        sound.weapons_at(&g, 5, cam, 1.);
        assert_eq!(sound.shared.weapons[1].load(Relaxed), 0, "hidden shooter");
        assert_eq!(sound.shared.signals.load(Relaxed), 0);
        sound.weapons_at(&g, 3, cam, 1.);
        assert_eq!(sound.shared.signals.swap(0, Relaxed), 1 << Note as u8);
        g.tick += 1;
        shot.tick = g.tick;
        shot.variant = Some(Variant::Crossbow);
        g.strikes.push_back(shot);
        sound.weapons_at(&g, 3, cam, 1.);
        assert_eq!(sound.shared.signals.load(Relaxed), 0);
        shot.variant = None;
        shot.player = 1;
        shot.weapon = Kind::Rider;
        g.strikes.push_back(shot);
        sound.weapons_at(&g, 1, cam, 1.);
        assert_eq!(sound.shared.signals.load(Relaxed), 0);
        shot.charged = true;
        g.strikes.push_back(shot);
        sound.weapons_at(&g, 1, cam, 1.);
        assert_eq!(sound.shared.signals.swap(0, Relaxed), 1 << Charge as u8);
        g.tick += 1;
        shot.tick = g.tick;
        shot.player = 6;
        shot.weapon = Kind::Siege;
        shot.charged = false;
        g.strikes.push_back(shot);
        sound.weapons_at(&g, 6, cam, 1.);
        assert_eq!(sound.shared.signals.load(Relaxed), 1 << Drive as u8);
    }
}
