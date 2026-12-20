// Local playback runs on its own clock. No audio event touches the simulation.
use crate::sim::{Game, Kind};
#[cfg(any(windows, test))]
use std::sync::atomic::{AtomicBool, AtomicU32, AtomicU8, Ordering::Relaxed};
#[cfg(any(windows, test))]
mod clan;
#[cfg(any(windows, test))]
mod war;

#[repr(u8)]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Cue {
    Burp,
    Hook,
    Blitz,
    Chord,
    Shutter,
    Coconut,
    Fore,
    Drive,
    Charge,
    Pumpjack,
    Cookie,
    Glasses,
    Note,
    Tony,
    Titan,
    Faultfire,
    EmberRune,
    GroveRune,
    FrostRune,
}

const POWERS: [Cue; 7] = [
    Cue::Burp,
    Cue::Hook,
    Cue::Blitz,
    Cue::Chord,
    Cue::Shutter,
    Cue::Coconut,
    Cue::Fore,
];

pub struct Sound {
    pub music: bool,
    pub voices: bool,
    #[cfg(any(windows, test))]
    shared: std::sync::Arc<Controls>,
    #[cfg(windows)]
    worker: Option<std::thread::JoinHandle<()>>,
}

impl Sound {
    pub fn new() -> Self {
        #[cfg(any(windows, test))]
        let shared = std::sync::Arc::new(Controls::new());
        #[cfg(windows)]
        let worker = {
            let ctl = shared.clone();
            std::thread::Builder::new()
                .name("Age of Mook audio".into())
                .spawn(move || output::run(&ctl))
                .ok()
        };
        Self {
            music: true,
            voices: true,
            #[cfg(any(windows, test))]
            shared,
            #[cfg(windows)]
            worker,
        }
    }
    pub fn toggle_music(&mut self) {
        self.music = !self.music;
        #[cfg(any(windows, test))]
        self.shared.music.store(self.music, Relaxed);
    }
    pub fn toggle_voice(&mut self) {
        self.voices = !self.voices;
        #[cfg(any(windows, test))]
        {
            self.shared.voices.store(self.voices, Relaxed);
            self.shared.reply.store(0, Relaxed);
        }
    }
    /// Worker through trader (0..8), then select / move / work or attack (0..3).
    pub fn voice(&mut self, unit: usize, action: usize) {
        if self.voices && unit < 8 && action < 3 {
            #[cfg(any(windows, test))]
            self.shared
                .reply
                .store((1 + unit * 3 + action) as u8, Relaxed);
        }
    }
    pub fn cue(&mut self, n: usize) {
        if n < 2 {
            #[cfg(any(windows, test))]
            self.shared.cues.fetch_or(1 << n, Relaxed);
        }
    }
    fn signal(&self, cue: Cue) {
        self.signal_mask(1 << cue as u8);
    }
    fn signal_mask(&self, mask: u32) {
        #[cfg(any(windows, test))]
        self.shared.signals.fetch_or(mask, Relaxed);
        #[cfg(not(any(windows, test)))]
        let _ = mask;
    }
    pub fn spell(&self, card: usize) {
        if let Some(c) = crate::cards::CARDS.get(card) {
            self.signal(match c.school {
                "Ember" => Cue::EmberRune,
                "Grove" => Cue::GroveRune,
                _ => Cue::FrostRune,
            });
        }
    }
    pub fn monster(&self) {
        self.signal(Cue::Faultfire);
    }
    pub fn power(&self, clan: usize) {
        if let Some(&cue) = POWERS.get(clan) {
            self.signal(cue);
        }
    }
    pub fn age(&mut self, clan: usize, age: u8) {
        match (clan, age) {
            (1, 2) => self.signal(Cue::Pumpjack),
            (3, 2) => self.signal(Cue::Glasses),
            _ => self.cue(0),
        }
    }
    pub fn salute(&self, clan: usize, unit: Kind) {
        if clan == 5 && matches!(unit, Kind::Scout | Kind::Rider) {
            self.signal(Cue::Tony);
        }
    }
    // Shots live for many ticks. Only the firing tick gets a sound. Group
    // volleys into one cue per kind and never reveal an enemy through fog.
    pub fn weapons_at(&self, game: &Game, me: usize, cam: (f32, f32), zoom: f32) {
        use Kind::*;
        let mut counts = [0u32; 5];
        let mut mounted = 0;
        let mut pans = [0f32; 5];
        let mut issued = 0u32;
        for shot in game
            .strikes
            .iter()
            .rev()
            .take_while(|s| s.tick == game.tick)
        {
            let (dx, dy) = (shot.from.0 - cam.0, shot.from.1 - cam.1);
            let pan = (dx - dy) * 33. * zoom / 640.;
            let sy = 310. + (dx + dy) * 17. * zoom;
            // A visible destination never reveals a hidden archer's location.
            if pan.abs() > 1.
                || !(42.0..613.).contains(&sy)
                || (shot.player != me && !game.point_in_sight(me, shot.from.0, shot.from.1))
            {
                continue;
            }
            let lane = match shot.weapon {
                Siege if shot.variant == Some(crate::sim::Variant::Ram) => 0,
                Siege => 3,
                Archer if shot.player == 1 && shot.variant.is_none() => 2,
                Archer | Keep | Tower | Castle => 1,
                Rider | Scout if shot.player != 5 => 4,
                _ => 0,
            };
            counts[lane] += 1;
            pans[lane] += pan;
            if lane == 4 && shot.weapon == Rider {
                // Contact from the rider also strikes a shield. Count the
                // attacking soldier only once toward the company response.
                mounted += 1;
                counts[0] += 1;
                pans[0] += pan;
            }
            if shot.player == me && shot.variant == Some(crate::sim::Variant::Behemoth) {
                issued |= 1 << Cue::Faultfire as u8;
                continue;
            }
            if shot.player != me || shot.variant.is_some() {
                continue;
            }
            let cue = match (me, shot.weapon) {
                (1, Kind::Rider) if shot.charged => Cue::Charge,
                (2, Kind::Siege) => Cue::Cookie,
                (3, Kind::Archer) => Cue::Note,
                (5, Kind::Scout | Kind::Rider) => Cue::Tony,
                (5, Kind::Siege) => Cue::Titan,
                (6, Kind::Siege) => Cue::Drive,
                _ => continue,
            };
            issued |= 1 << cue as u8;
        }
        #[cfg(not(any(windows, test)))]
        let _ = (counts, mounted, pans);
        #[cfg(any(windows, test))]
        for (i, &count) in counts.iter().enumerate() {
            if count > 0 {
                let pan = (128. + 127. * pans[i] / count as f32).round() as u32;
                let people = if i == 0 { count - mounted } else { count };
                self.shared.weapons[i].store((people << 8) | pan, Relaxed);
            }
        }
        if issued != 0 {
            self.signal_mask(issued);
        }
    }
    pub fn battle(&mut self, combat: bool) {
        #[cfg(windows)]
        {
            self.shared.combat.store(combat, Relaxed);
            // Do not lose a short volley between audio blocks.
            if combat {
                self.shared.pulse.store(true, Relaxed);
            }
        }
        #[cfg(not(windows))]
        let _ = combat;
    }
}
#[cfg(windows)]
impl Drop for Sound {
    fn drop(&mut self) {
        self.shared.stop.store(true, Relaxed);
        if let Some(worker) = self.worker.take() {
            let _ = worker.join();
        }
    }
}

#[cfg(any(windows, test))]
struct Controls {
    music: AtomicBool,
    voices: AtomicBool,
    combat: AtomicBool,
    pulse: AtomicBool,
    reply: AtomicU8,
    cues: AtomicU8,
    signals: AtomicU32,
    weapons: [AtomicU32; 5],
    #[cfg(windows)]
    stop: AtomicBool,
}

#[cfg(any(windows, test))]
impl Controls {
    fn new() -> Self {
        Self {
            music: AtomicBool::new(true),
            voices: AtomicBool::new(true),
            combat: AtomicBool::new(false),
            pulse: AtomicBool::new(false),
            reply: AtomicU8::new(0),
            cues: AtomicU8::new(0),
            signals: AtomicU32::new(0),
            weapons: std::array::from_fn(|_| AtomicU32::new(0)),
            #[cfg(windows)]
            stop: AtomicBool::new(false),
        }
    }
}

#[cfg(any(windows, test))]
mod mix {
    use super::{clan, Controls, Relaxed};
    use std::f32::consts::TAU;
    pub const RATE: usize = 22_050;
    const LOOP: usize = 32 * RATE;
    const GRACE: usize = 6 * RATE;
    const PEACE: &[u8; LOOP * 2] = include_bytes!("../../public/audio/peace.pcm");
    const BATTLE: &[u8; LOOP * 2] = include_bytes!("../../public/audio/battle.pcm");
    const VOICES: &[u8; 48 * RATE * 2] = include_bytes!("../../public/audio/voices.pcm");

    pub(super) fn sample(data: &[u8], frame: usize) -> f32 {
        let i = frame * 2;
        i16::from_le_bytes([data[i], data[i + 1]]) as f32 / 32768.
    }

    // Synthesize short sounds once. Each effect has its own slot and a
    // retrigger delay, so a crowd of fighters never stacks hundreds of hits.
    fn effect(id: usize) -> Vec<f32> {
        let duration = [0.19, 0.34][id];
        let mut seed = 0x75df41u32;
        let mut prev = 0.;
        (0..(duration * RATE as f32) as usize)
            .map(|i| {
                let t = i as f32 / RATE as f32;
                let note = |hz: f32| (TAU * hz * t).sin();
                seed = seed.wrapping_mul(1664525).wrapping_add(1013904223);
                let white = seed as i32 as f32 / 2147483648.;
                let edge = white - prev;
                prev = white;
                let x = match id {
                    0 => (0.13 * note(880.) + 0.067 * note(1320.)) * (-23. * t).exp(),
                    _ => {
                        0.16 * edge * (-46. * t).exp()
                            + 0.19 * note(155.) * (-32. * t).exp()
                            + (0.074 * note(1547.) + 0.043 * note(2331.) + 0.042 * note(3259.))
                                * (-14. * t).exp()
                    }
                };
                x * (t * 700.).min(1.) * ((duration - t) * 80.).min(1.)
            })
            .collect()
    }

    pub struct Mixer {
        clock: usize,
        grace: usize,
        weight: f32,
        volume: f32,
        current: Option<usize>,
        reply_frame: usize,
        next: [usize; 24],
        voice_gain: f32,
        clan: clan::Player,
        field: super::war::Field,
        sounds: [Vec<f32>; 2],
        pos: [usize; 2],
        cooldown: [usize; 2],
    }
    impl Mixer {
        pub fn new() -> Self {
            let sounds = std::array::from_fn(effect);
            Self {
                clock: 0,
                grace: 0,
                weight: 0.,
                volume: 0.,
                current: None,
                reply_frame: 0,
                next: [0; 24],
                voice_gain: 0.,
                pos: std::array::from_fn(|i| sounds[i].len()),
                sounds,
                cooldown: [0; 2],
                clan: clan::Player::new(),
                field: Default::default(),
            }
        }
        #[cfg(test)]
        pub fn render(&mut self, ctl: &Controls, out: &mut [i16]) {
            self.render_block::<1>(ctl, out)
        }
        pub fn render_stereo(&mut self, ctl: &Controls, out: &mut [i16]) {
            self.render_block::<2>(ctl, out)
        }
        fn render_block<const CHANNELS: usize>(&mut self, ctl: &Controls, out: &mut [i16]) {
            let music = ctl.music.load(Relaxed);
            let voices = ctl.voices.load(Relaxed);
            if !voices {
                ctl.reply.store(0, Relaxed);
            }
            let field = self.field.begin(ctl, voices);
            let fighting = ctl.pulse.swap(false, Relaxed) || ctl.combat.load(Relaxed) || field;
            let triggers = ctl.cues.swap(0, Relaxed);
            self.clan.trigger(ctl.signals.swap(0, Relaxed));
            for i in 0..self.sounds.len() {
                if triggers & (1 << i) != 0 && self.cooldown[i] == 0 {
                    self.pos[i] = 0;
                    self.cooldown[i] = [RATE / 5, RATE / 2][i];
                }
            }
            if fighting {
                self.grace = GRACE;
            }
            for frame in out.chunks_exact_mut(CHANNELS) {
                // Leave at most one response pending. Later orders supersede
                // earlier unspoken ones. Alternate takes only on playback.
                if self.current.is_none() && voices && ctl.reply.load(Relaxed) != 0 {
                    let number = ctl.reply.swap(0, Relaxed);
                    if number > 0 && number <= 24 {
                        let key = number as usize - 1;
                        self.current = Some((2 * key + self.next[key]) * RATE);
                        self.next[key] ^= 1;
                        self.reply_frame = 0;
                    }
                }
                let mut x = 0.;
                if let Some(start) = self.current {
                    self.voice_gain =
                        (self.voice_gain + if voices { 0.01 } else { -0.01 }).clamp(0., 1.);
                    x += sample(VOICES, start + self.reply_frame) * self.voice_gain * 0.8;
                    self.reply_frame += 1;
                    if self.reply_frame >= RATE || self.voice_gain == 0. {
                        self.current = None;
                    }
                }
                // Both scores keep the same sample position. Return to the
                // calm arrangement six seconds after the last combat block.
                if self.grace > 0 {
                    self.weight = (self.weight + 1. / (1.2 * RATE as f32)).min(1.);
                    if !fighting {
                        self.grace -= 1;
                    }
                } else {
                    self.weight = (self.weight - 1. / (2.2 * RATE as f32)).max(0.);
                }
                let level = if !music {
                    0.
                } else if self.current.is_some() {
                    0.22
                } else {
                    0.35
                };
                self.volume += (level - self.volume).clamp(-0.00026, 0.00012);
                if self.volume > 0. {
                    x += self.volume
                        * ((1. - self.weight).sqrt() * sample(PEACE, self.clock)
                            + self.weight.sqrt() * sample(BATTLE, self.clock));
                }
                self.clock = (self.clock + 1) % LOOP;
                for i in 0..self.sounds.len() {
                    if let Some(&v) = self.sounds[i].get(self.pos[i]) {
                        x += v;
                        self.pos[i] += 1;
                    }
                    self.cooldown[i] = self.cooldown[i].saturating_sub(1);
                }
                x += self.clan.sample(self.current.is_some());
                let fx = self.field.sample(voices, self.current.is_some());
                for (i, dest) in frame.iter_mut().enumerate() {
                    let x = x + fx[i];
                    // Soft knee only on coincident peaks. Preserve headroom.
                    let excess = (x.abs() - 0.82).max(0.);
                    let signal = if excess > 0. {
                        x.signum() * (0.82 + 0.17 * excess / (0.17 + excess))
                    } else {
                        x
                    };
                    *dest = (signal * 32767.).round() as i16;
                }
            }
        }
    }

    #[cfg(test)]
    mod tests {
        use super::*;
        fn advance(m: &mut Mixer, c: &Controls, n: usize) -> Vec<i16> {
            let mut buf = vec![0; n];
            m.render(c, &mut buf);
            buf
        }
        #[test]
        fn menu_loop_and_combat_fades() {
            let c = Controls::new();
            let mut m = Mixer::new();
            let menu = advance(&mut m, &c, LOOP);
            assert_eq!(m.clock, 0);
            assert!(menu.iter().any(|x| *x != 0));
            let next = advance(&mut m, &c, RATE);
            assert_eq!(menu[RATE / 2..RATE], next[RATE / 2..]);
            c.combat.store(true, Relaxed);
            advance(&mut m, &c, 2 * RATE);
            assert_eq!(m.weight, 1.);
            c.combat.store(false, Relaxed);
            advance(&mut m, &c, GRACE);
            assert_eq!(m.weight, 1.);
            advance(&mut m, &c, 441);
            assert!(m.weight < 1.);
            c.pulse.store(true, Relaxed);
            advance(&mut m, &c, 441);
            assert_eq!(m.grace, GRACE);
            advance(&mut m, &c, 9 * RATE);
            assert_eq!(m.weight, 0.);
        }
        #[test]
        fn speech_uses_distinct_slots_and_latest_order_only() {
            let c = Controls::new();
            let mut m = Mixer::new();
            c.music.store(false, Relaxed);
            for id in 1..=24 {
                c.reply.store(id, Relaxed);
                let a = advance(&mut m, &c, RATE);
                c.reply.store(id, Relaxed);
                let b = advance(&mut m, &c, RATE);
                assert_ne!(a, b);
                assert!(a.iter().any(|n| *n != 0) && b.iter().any(|n| *n != 0));
            }
            c.reply.store(4, Relaxed);
            advance(&mut m, &c, 1000);
            c.reply.store(6, Relaxed);
            c.reply.store(9, Relaxed);
            advance(&mut m, &c, RATE - 1000);
            assert_eq!(m.current, None);
            advance(&mut m, &c, 1);
            assert_eq!(m.current, Some(16 * RATE));
            c.voices.store(false, Relaxed);
            advance(&mut m, &c, 110);
            assert_eq!(m.current, None);
            assert_eq!(advance(&mut m, &c, 256), [0; 256]);
            c.music.store(true, Relaxed);
            assert!(advance(&mut m, &c, RATE).iter().any(|n| *n != 0));
        }
        #[test]
        fn clashes_are_limited_and_independent_of_music_and_replies() {
            let c = Controls::new();
            let mut m = Mixer::new();
            c.music.store(false, Relaxed);
            c.voices.store(false, Relaxed);
            c.cues.store(2, Relaxed);
            let block = advance(&mut m, &c, 441);
            assert!(block.iter().any(|n| *n != 0));
            for _ in 0..24 {
                c.cues.store(2, Relaxed);
                advance(&mut m, &c, 441);
            }
            assert_eq!(m.cooldown[1], 0);
            assert_eq!(m.pos[1], m.sounds[1].len());
            c.cues.store(2, Relaxed);
            assert_eq!(block, advance(&mut m, &c, 441));
        }
    }
}

#[cfg(windows)]
mod output {
    use super::{
        mix::{Mixer, RATE},
        Controls, Relaxed,
    };
    use std::{ffi::c_void, mem::size_of, ptr};
    type Handle = *mut c_void;
    const WAVE_MAPPER: u32 = u32::MAX;
    const CALLBACK_EVENT: u32 = 0x50000;
    const WHDR_DONE: u32 = 1;
    const FRAMES: usize = RATE / 50; // 20 ms
    const COUNT: usize = 3;

    #[repr(C, packed)]
    struct Format {
        tag: u16,
        channels: u16,
        frequency: u32,
        bytes_per_second: u32,
        frame_bytes: u16,
        bits: u16,
        extra: u16,
    }
    #[repr(C)]
    struct Header {
        samples: *mut i16,
        bytes: u32,
        recorded: u32,
        user: usize,
        flags: u32,
        loops: u32,
        next: *mut Header,
        reserved: usize,
    }
    struct Block {
        header: Header,
        data: [i16; FRAMES * 2],
    }
    const HEADER_SIZE: u32 = size_of::<Header>() as u32;
    #[cfg(target_pointer_width = "64")]
    const _: () = assert!(HEADER_SIZE == 48 && size_of::<Format>() == 18);

    #[link(name = "winmm")]
    unsafe extern "system" {
        fn waveOutOpen(
            out: *mut Handle,
            device: u32,
            format: *const Format,
            callback: usize,
            instance: usize,
            flags: u32,
        ) -> u32;
        fn waveOutPrepareHeader(out: Handle, header: *mut Header, size: u32) -> u32;
        fn waveOutWrite(out: Handle, header: *mut Header, size: u32) -> u32;
        fn waveOutReset(out: Handle) -> u32;
        fn waveOutUnprepareHeader(out: Handle, header: *mut Header, size: u32) -> u32;
        fn waveOutClose(out: Handle) -> u32;
    }
    #[link(name = "kernel32")]
    unsafe extern "system" {
        fn CreateEventW(
            security: *const c_void,
            manual: i32,
            initial: i32,
            name: *const u16,
        ) -> Handle;
        fn WaitForSingleObject(object: Handle, millis: u32) -> u32;
        fn CloseHandle(object: Handle) -> i32;
    }
    pub fn run(ctl: &Controls) {
        let format = Format {
            tag: 1,
            channels: 2,
            frequency: RATE as u32,
            bytes_per_second: 4 * RATE as u32,
            frame_bytes: 4,
            bits: 16,
            extra: 0,
        };
        // SAFETY: the device, event and buffers belong solely to this thread.
        // Each prepared header and PCM array has a fixed address until reset
        // and unprepare. Read a submitted buffer only once WinMM marks it done.
        unsafe {
            let event = CreateEventW(ptr::null(), 0, 0, ptr::null());
            if event.is_null() {
                return;
            }
            let mut handle = ptr::null_mut();
            if waveOutOpen(
                &mut handle,
                WAVE_MAPPER,
                &format,
                event as usize,
                0,
                CALLBACK_EVENT,
            ) != 0
            {
                CloseHandle(event);
                return; // A missing output device does not prevent play.
            }
            let mut mix = Mixer::new();
            let mut blocks: Box<[Block; COUNT]> = Box::new(std::array::from_fn(|_| Block {
                header: Header {
                    samples: ptr::null_mut(),
                    bytes: (4 * FRAMES) as u32,
                    recorded: 0,
                    user: 0,
                    flags: 0,
                    loops: 0,
                    next: ptr::null_mut(),
                    reserved: 0,
                },
                data: [0; FRAMES * 2],
            }));
            let base = blocks.as_mut_ptr();
            let mut prepared = 0;
            let mut submitted = 0;
            for i in 0..COUNT {
                let block = base.add(i);
                let header = ptr::addr_of_mut!((*block).header);
                (*header).samples = ptr::addr_of_mut!((*block).data).cast::<i16>();
                if waveOutPrepareHeader(handle, header, HEADER_SIZE) != 0 {
                    break;
                }
                prepared += 1;
                mix.render_stereo(ctl, &mut (*block).data);
                if waveOutWrite(handle, header, HEADER_SIZE) != 0 {
                    break;
                }
                submitted += 1;
            }
            let mut index = 0;
            // A completion event can represent multiple finished buffers.
            // Always requeue in submission order, including after a stall.
            while submitted == COUNT && !ctl.stop.load(Relaxed) {
                let block = base.add(index);
                let header = ptr::addr_of_mut!((*block).header);
                if ptr::read_volatile(ptr::addr_of!((*header).flags)) & WHDR_DONE == 0 {
                    if WaitForSingleObject(event, 40) == u32::MAX {
                        break;
                    }
                    continue;
                }
                mix.render_stereo(ctl, &mut (*block).data);
                if waveOutWrite(handle, header, HEADER_SIZE) != 0 {
                    break;
                }
                index = (index + 1) % COUNT;
            }
            waveOutReset(handle);
            let mut released = true;
            for i in 0..prepared {
                let header = ptr::addr_of_mut!((*base.add(i)).header);
                if waveOutUnprepareHeader(handle, header, HEADER_SIZE) != 0 {
                    released = false;
                }
            }
            // On a failed driver shutdown, never release memory or signal
            // handles still owned by the playback device.
            if !released {
                std::mem::forget(blocks);
            }
            if waveOutClose(handle) == 0 {
                CloseHandle(event);
            }
        }
    }
}
