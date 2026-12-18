//! The call's sound, without any device (round 134): everything here is plain arithmetic on 48 kHz
//! mono f32 in [-1, 1], so it is tested as it is. The devices (devices.rs) and the connections
//! (engine.rs) only move samples in and out of these.

use std::collections::{HashMap, VecDeque};

/// Everything inside runs at 48 kHz mono — Opus's own rate, and the echo canceller's.
pub const RATE: u32 = 48_000;
/// One echo-canceller step: 10 ms.
pub const FRAME: usize = 480;
/// One Opus packet: 20 ms.
pub const PACKET: usize = 960;

/// Interleaved samples of `channels` channels → mono (their average).
pub fn downmix(interleaved: &[f32], channels: usize) -> Vec<f32> {
    if channels <= 1 { return interleaved.to_vec(); }
    interleaved.chunks(channels).map(|c| c.iter().sum::<f32>() / channels as f32).collect()
}

/// Mono → interleaved `channels` channels (the same sample in each).
pub fn upmix_into(mono: &[f32], channels: usize, out: &mut [f32]) {
    if channels <= 1 { out[..mono.len()].copy_from_slice(mono); return; }
    for (i, s) in mono.iter().enumerate() {
        for c in 0..channels { out[i * channels + c] = *s; }
    }
}

/// A rate converter for devices that will not run at 48 kHz (linear: speech, not music).
#[derive(Debug, Clone)]
pub struct Resampler { step: f64, pos: f64, last: f32 }

impl Resampler {
    pub fn new(from: u32, to: u32) -> Self { Self { step: from as f64 / to as f64, pos: 0.0, last: 0.0 } }
    pub fn passthrough(&self) -> bool { (self.step - 1.0).abs() < 1e-9 }
    /// `input` at the first rate → appended to `out` at the second.
    pub fn process(&mut self, input: &[f32], out: &mut Vec<f32>) {
        if self.passthrough() { out.extend_from_slice(input); return; }
        if input.is_empty() { return; }
        // pos is measured from the sample BEFORE input[0] (`last`), so the joint between calls is smooth.
        let at = |i: isize, last: f32| if i < 0 { last } else { input[i as usize] };
        while self.pos < input.len() as f64 {
            let i = self.pos.floor() as isize - 1;
            let f = (self.pos - self.pos.floor()) as f32;
            let a = at(i, self.last);
            let b = at(i + 1, self.last);
            out.push(a + (b - a) * f);
            self.pos += self.step;
        }
        self.pos -= input.len() as f64;
        self.last = *input.last().unwrap();
    }
}

/// Samples in, fixed-size frames out.
#[derive(Debug, Default)]
pub struct Framer { buf: Vec<f32> }

impl Framer {
    pub fn push(&mut self, s: &[f32]) { self.buf.extend_from_slice(s); }
    pub fn next(&mut self, n: usize) -> Option<Vec<f32>> {
        if self.buf.len() < n { return None; }
        let rest = self.buf.split_off(n);
        Some(std::mem::replace(&mut self.buf, rest))
    }
    pub fn clear(&mut self) { self.buf.clear(); }
}

/// The microphone's level the way WebRTC reports `audioLevel` (0..1, linear): the loudest sample,
/// falling slowly — what the call screen's "speaking" ring reads (mediaEngine: > 0.04 is a voice).
#[derive(Debug, Default, Clone, Copy)]
pub struct Level { value: f32 }

impl Level {
    pub fn update(&mut self, frame: &[f32]) -> f32 {
        let peak = frame.iter().fold(0f32, |m, s| m.max(s.abs())).min(1.0);
        // Down by ~40% per 10 ms: a word keeps it up, a pause lets it go within ~0.1 s.
        self.value = peak.max(self.value * 0.6);
        self.value
    }
    pub fn get(&self) -> f32 { self.value }
}

/// Over 1.0 is folded softly instead of clipped (several voices at once).
pub fn soft_clip(x: f32) -> f32 {
    if x.abs() <= 0.8 { x } else { x.signum() * (0.8 + 0.2 * ((x.abs() - 0.8) / 0.2).tanh()) }
}

/// What to do with a packet that arrives, given the sequence number expected next.
#[derive(Debug, PartialEq, Eq)]
pub enum Arrival {
    /// The one expected (or the first): decode it.
    InOrder,
    /// `n` packets were lost before it: conceal them (the last one from this packet's FEC), then decode it.
    AfterLoss(u16),
    /// Older than one already played (late or repeated): dropped.
    Late,
    /// So far off that the stream restarted: decode it and start counting from it.
    Restart,
}

/// Sequence numbers wrap at 65536; a gap of up to 5 packets (100 ms) is concealed, more is a restart.
pub fn arrival(expected: Option<u16>, seq: u16) -> Arrival {
    let Some(want) = expected else { return Arrival::InOrder };
    let ahead = seq.wrapping_sub(want);
    if ahead == 0 { Arrival::InOrder }
    else if ahead <= 5 { Arrival::AfterLoss(ahead) }
    else if ahead > 0x8000 && want.wrapping_sub(seq) <= 200 { Arrival::Late }
    else { Arrival::Restart }
}

/// One voice waiting to be played: a little is kept in hand so the network's unevenness is not
/// heard (60 ms before it starts, again after it ran dry), and never more than 300 ms (catches up).
#[derive(Debug, Default)]
pub struct PlayBuffer { buf: VecDeque<f32>, primed: bool }

pub const START_AFTER: usize = RATE as usize * 60 / 1000;
pub const MAX_KEPT: usize = RATE as usize * 300 / 1000;
pub const KEEP_AFTER_TRIM: usize = RATE as usize * 80 / 1000;

impl PlayBuffer {
    pub fn push(&mut self, s: &[f32]) {
        self.buf.extend(s.iter().copied());
        if self.buf.len() > MAX_KEPT {
            let extra = self.buf.len() - KEEP_AFTER_TRIM;
            self.buf.drain(..extra);
        }
        if !self.primed && self.buf.len() >= START_AFTER { self.primed = true; }
    }
    /// Up to `out.len()` samples ADDED into `out` (silence where there are none).
    pub fn mix_into(&mut self, out: &mut [f32], gain: f32) {
        if !self.primed { return; }
        let n = out.len().min(self.buf.len());
        for (o, s) in out.iter_mut().zip(self.buf.drain(..n)) { *o += s * gain; }
        if self.buf.is_empty() { self.primed = false; }
    }
    pub fn len(&self) -> usize { self.buf.len() }
    pub fn is_empty(&self) -> bool { self.buf.is_empty() }
    pub fn clear(&mut self) { self.buf.clear(); self.primed = false; }
}

/// Everyone's voice into one: each remote audio track is a source, switched off while the call
/// shows that person muted ("what you see is what you hear", round 60 — mediaEngine sets it).
#[derive(Debug, Default)]
pub struct Mixer { sources: HashMap<String, (PlayBuffer, bool)> }

impl Mixer {
    pub fn add(&mut self, key: &str) { self.sources.entry(key.to_string()).or_insert((PlayBuffer::default(), true)); }
    pub fn remove(&mut self, key: &str) { self.sources.remove(key); }
    pub fn remove_prefix(&mut self, prefix: &str) { self.sources.retain(|k, _| !k.starts_with(prefix)); }
    pub fn set_enabled(&mut self, key: &str, on: bool) {
        if let Some((b, e)) = self.sources.get_mut(key) { *e = on; if !on { b.clear(); } }
    }
    pub fn push(&mut self, key: &str, pcm: &[f32]) {
        if let Some((b, on)) = self.sources.get_mut(key) { if *on { b.push(pcm); } }
    }
    pub fn has(&self, key: &str) -> bool { self.sources.contains_key(key) }
    pub fn is_empty(&self) -> bool { self.sources.is_empty() }
    /// The next `out.len()` samples of everyone together (out is overwritten).
    pub fn fill(&mut self, out: &mut [f32], volume: f32) {
        out.iter_mut().for_each(|s| *s = 0.0);
        for (b, on) in self.sources.values_mut() { if *on { b.mix_into(out, volume); } }
        out.iter_mut().for_each(|s| *s = soft_clip(*s));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sine(hz: f32, n: usize, rate: u32) -> Vec<f32> {
        (0..n).map(|i| (i as f32 * hz * std::f32::consts::TAU / rate as f32).sin() * 0.5).collect()
    }

    #[test]
    fn down_and_up_mix() {
        assert_eq!(downmix(&[1.0, 0.0, 0.5, 0.5], 2), vec![0.5, 0.5]);
        let mut out = [0f32; 4];
        upmix_into(&[0.25, -0.25], 2, &mut out);
        assert_eq!(out, [0.25, 0.25, -0.25, -0.25]);
    }

    #[test]
    fn resampling_keeps_the_length_and_the_tone() {
        // 44.1 kHz → 48 kHz, fed in uneven pieces like a device does.
        let input = sine(440.0, 44_100, 44_100);
        let mut r = Resampler::new(44_100, 48_000);
        let mut out = vec![];
        for piece in input.chunks(441 + 7) { r.process(piece, &mut out); }
        assert!((out.len() as i64 - 48_000).abs() <= 2, "{}", out.len());
        // Still a 440 Hz tone: zero crossings ≈ 880 per second.
        let crossings = out.windows(2).filter(|w| w[0] < 0.0 && w[1] >= 0.0 || w[0] >= 0.0 && w[1] < 0.0).count();
        assert!((870..=890).contains(&crossings), "{crossings}");
        // 48 kHz → 48 kHz touches nothing.
        let mut same = Resampler::new(48_000, 48_000);
        let mut o2 = vec![];
        same.process(&[0.1, 0.2], &mut o2);
        assert_eq!(o2, vec![0.1, 0.2]);
    }

    #[test]
    fn frames_come_out_whole() {
        let mut f = Framer::default();
        f.push(&vec![0.0; 700]);
        assert_eq!(f.next(FRAME).map(|v| v.len()), Some(FRAME));
        assert!(f.next(FRAME).is_none());
        f.push(&vec![0.0; 300]);
        assert_eq!(f.next(FRAME).map(|v| v.len()), Some(FRAME));
    }

    #[test]
    fn level_rises_at_once_and_falls_within_a_tenth_of_a_second() {
        let mut l = Level::default();
        assert!(l.update(&sine(300.0, FRAME, RATE)) > 0.45);
        for _ in 0..10 { l.update(&[0.0; FRAME]); }
        assert!(l.get() < 0.04, "{}", l.get());   // below the "speaking" line after 100 ms of quiet
    }

    #[test]
    fn sequence_numbers_lost_late_and_wrapped() {
        assert_eq!(arrival(None, 7), Arrival::InOrder);
        assert_eq!(arrival(Some(7), 7), Arrival::InOrder);
        assert_eq!(arrival(Some(7), 9), Arrival::AfterLoss(2));
        assert_eq!(arrival(Some(65535), 1), Arrival::AfterLoss(2));   // across the wrap
        assert_eq!(arrival(Some(10), 8), Arrival::Late);
        assert_eq!(arrival(Some(1), 65534), Arrival::Late);           // late across the wrap
        assert_eq!(arrival(Some(10), 5000), Arrival::Restart);
    }

    #[test]
    fn a_voice_starts_after_60ms_and_never_lags_more_than_300ms() {
        let mut b = PlayBuffer::default();
        let mut out = vec![0f32; FRAME];
        b.push(&vec![0.5; FRAME * 2]);              // 20 ms: not yet
        b.mix_into(&mut out, 1.0);
        assert!(out.iter().all(|s| *s == 0.0));
        b.push(&vec![0.5; FRAME * 4]);              // 60 ms: plays
        b.mix_into(&mut out, 1.0);
        assert!(out.iter().all(|s| *s == 0.5));
        b.push(&vec![0.1; RATE as usize]);          // a second at once (a stall): trimmed to 80 ms
        assert_eq!(b.len(), KEEP_AFTER_TRIM);
    }

    #[test]
    fn the_mixer_adds_voices_and_leaves_muted_ones_out() {
        let mut m = Mixer::default();
        m.add("a"); m.add("b");
        m.push("a", &vec![0.3; START_AFTER]);
        m.push("b", &vec![0.3; START_AFTER]);
        let mut out = vec![0f32; FRAME];
        m.fill(&mut out, 1.0);
        assert!((out[0] - 0.6).abs() < 1e-6);
        m.set_enabled("b", false);                  // shown muted: not heard
        m.push("b", &vec![0.3; START_AFTER]);
        m.fill(&mut out, 1.0);
        assert!((out[0] - 0.3).abs() < 1e-6);
        m.remove_prefix("a");
        assert!(!m.has("a") && m.has("b"));
    }

    #[test]
    fn loud_sums_are_folded_not_clipped() {
        assert_eq!(soft_clip(0.5), 0.5);
        assert!(soft_clip(1.6) < 1.0 && soft_clip(1.6) > 0.95);
        assert!(soft_clip(-3.0) >= -1.0 && soft_clip(-3.0) < -0.95);
    }
}
