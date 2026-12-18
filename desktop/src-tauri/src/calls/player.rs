//! Round 137 — "listening to audio doesn't work in desktop version on linux … the audio doesn't
//! start". WebKitGTK plays sound through GStreamer, and without its "good" plugins (optional on Arch:
//! gst-plugins-good) there is no audio sink and no WAV reader — every <audio> stays silent. The Linux
//! app now plays sound itself, the way its calls do: files decoded here in pure Rust (symphonia: WAV,
//! MP3, AAC/M4A, Ogg Vorbis, FLAC), mixed and played through cpal (ALSA — PipeWire and PulseAudio
//! answer it). The webview's expo-audio players are stood in for (src/platform/web/expo-audio.js).
//!
//! One thread holds the output stream: opened when something plays, closed after a few quiet
//! seconds (no device held open for nothing).

use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};
use cpal::{SampleFormat, SizedSample, Stream, StreamConfig};
use serde::Serialize;
use std::collections::HashMap;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::mpsc::{channel, Sender};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

/// A decoded sound: interleaved 16-bit samples at its own rate.
pub struct Sound { pub pcm: Vec<i16>, pub channels: usize, pub rate: u32 }
impl Sound {
    pub fn frames(&self) -> usize { self.pcm.len() / self.channels.max(1) }
    pub fn seconds(&self) -> f64 { self.frames() as f64 / self.rate.max(1) as f64 }
    /// One frame as (left, right) in [-1, 1], between two frames by `pos`'s fraction.
    fn at(&self, pos: f64) -> (f32, f32) {
        let n = self.frames();
        if n == 0 { return (0.0, 0.0); }
        let i = (pos as usize).min(n - 1);
        let j = (i + 1).min(n - 1);
        let f = (pos - i as f64) as f32;
        let get = |k: usize| -> (f32, f32) {
            let c = self.channels;
            let l = self.pcm[k * c] as f32 / 32768.0;
            let r = if c > 1 { self.pcm[k * c + 1] as f32 / 32768.0 } else { l };
            (l, r)
        };
        let (a, b) = (get(i), get(j));
        (a.0 + (b.0 - a.0) * f, a.1 + (b.1 - a.1) * f)
    }
}

/// The most a file may decode to (16-bit samples): ~11 min of CD stereo, ~1 h of a voice message.
/// Longer: refused, and the webview's own player is tried.
pub const MAX_SAMPLES: usize = 64 * 1024 * 1024;

/// A file's bytes → its sound. Tested.
pub fn decode(bytes: Vec<u8>) -> Result<Sound, String> {
    use symphonia::core::audio::SampleBuffer;
    use symphonia::core::codecs::{DecoderOptions, CODEC_TYPE_NULL};
    use symphonia::core::errors::Error as SErr;
    use symphonia::core::formats::FormatOptions;
    use symphonia::core::io::MediaSourceStream;
    use symphonia::core::meta::MetadataOptions;
    use symphonia::core::probe::Hint;
    let mss = MediaSourceStream::new(Box::new(std::io::Cursor::new(bytes)), Default::default());
    let probed = symphonia::default::get_probe()
        .format(&Hint::new(), mss, &FormatOptions::default(), &MetadataOptions::default())
        .map_err(|e| format!("not a sound this app reads ({e})"))?;
    let mut format = probed.format;
    let track = format.tracks().iter().find(|t| t.codec_params.codec != CODEC_TYPE_NULL).ok_or("no sound in it")?;
    let tid = track.id;
    let mut dec = symphonia::default::get_codecs().make(&track.codec_params, &DecoderOptions::default()).map_err(|e| e.to_string())?;
    let mut rate = track.codec_params.sample_rate.unwrap_or(0);
    let mut channels = track.codec_params.channels.map(|c| c.count()).unwrap_or(0);
    let mut pcm: Vec<i16> = Vec::new();
    let mut buf: Option<SampleBuffer<i16>> = None;
    loop {
        let packet = match format.next_packet() {
            Ok(p) => p,
            Err(SErr::IoError(e)) if e.kind() == std::io::ErrorKind::UnexpectedEof => break,
            Err(SErr::ResetRequired) => break,
            Err(e) => { if pcm.is_empty() { return Err(e.to_string()); } break; }
        };
        if packet.track_id() != tid { continue; }
        let decoded = match dec.decode(&packet) {
            Ok(d) => d,
            Err(SErr::DecodeError(_)) => continue,   // one bad packet: skipped
            Err(e) => return Err(e.to_string()),
        };
        let spec = *decoded.spec();
        rate = spec.rate;
        channels = spec.channels.count();
        if buf.as_ref().is_none_or(|b| b.capacity() < decoded.capacity() * channels) {
            buf = Some(SampleBuffer::<i16>::new(decoded.capacity() as u64, spec));
        }
        let b = buf.as_mut().unwrap();
        b.copy_interleaved_ref(decoded);
        if pcm.len() + b.samples().len() > MAX_SAMPLES { return Err("too_long".into()); }
        pcm.extend_from_slice(b.samples());
    }
    if rate == 0 || channels == 0 { return Err("no sound in it".into()); }
    Ok(Sound { pcm, channels, rate })
}

struct Voice { sound: Arc<Sound>, pos: f64, playing: bool, volume: f32, looping: bool, ended: bool }

/// Everything that plays, mixed. Pure but for its lock — tested.
#[derive(Default)]
pub struct Mix { voices: HashMap<u64, Voice> }

impl Mix {
    /// `frames` frames at `rate` into `out` (interleaved, `channels` wide).
    pub fn fill(&mut self, out: &mut [f32], channels: usize, rate: u32) {
        out.iter_mut().for_each(|s| *s = 0.0);
        let frames = out.len() / channels.max(1);
        for v in self.voices.values_mut() {
            if !v.playing { continue; }
            let step = v.sound.rate as f64 / rate.max(1) as f64;
            let n = v.sound.frames() as f64;
            for f in 0..frames {
                if v.pos >= n {
                    if v.looping && n > 0.0 { v.pos = 0.0; } else { v.playing = false; v.ended = true; break; }
                }
                let (l, r) = v.sound.at(v.pos);
                let (l, r) = (l * v.volume, r * v.volume);
                if channels == 1 { out[f] += (l + r) * 0.5; } else { out[f * channels] += l; out[f * channels + 1] += r; }
                v.pos += step;
            }
        }
        for s in out.iter_mut() { *s = s.clamp(-1.0, 1.0); }
    }
    pub fn any_playing(&self) -> bool { self.voices.values().any(|v| v.playing) }
}

#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct State { pub id: u64, pub position: f64, pub duration: f64, pub playing: bool, pub ended: bool }

enum Cmd { Wake }

/// The app's player (managed state).
pub struct Player { mix: Arc<Mutex<Mix>>, next: AtomicU64, tx: Mutex<Option<Sender<Cmd>>> }

impl Default for Player {
    fn default() -> Self { Self { mix: Arc::new(Mutex::new(Mix::default())), next: AtomicU64::new(1), tx: Mutex::new(None) } }
}

impl Player {
    pub fn load(&self, sound: Sound) -> (u64, f64) {
        let id = self.next.fetch_add(1, Ordering::Relaxed);
        let secs = sound.seconds();
        let mut m = self.mix.lock().unwrap();
        // A page that never closes its players can't fill the memory: the oldest stopped ones go.
        if m.voices.len() >= 64 {
            let mut idle: Vec<u64> = m.voices.iter().filter(|(_, v)| !v.playing).map(|(k, _)| *k).collect();
            idle.sort();
            for k in idle.into_iter().take(16) { m.voices.remove(&k); }
        }
        m.voices.insert(id, Voice { sound: Arc::new(sound), pos: 0.0, playing: false, volume: 1.0, looping: false, ended: false });
        (id, secs)
    }
    pub fn control(&self, id: u64, op: &str, value: Option<f64>) -> Result<(), String> {
        let mut m = self.mix.lock().unwrap();
        if op == "close" { m.voices.remove(&id); return Ok(()); }
        let v = m.voices.get_mut(&id).ok_or("no such sound")?;
        match op {
            "play" => { if v.ended || v.pos >= v.sound.frames() as f64 { v.pos = 0.0; } v.playing = true; v.ended = false; }
            "pause" => v.playing = false,
            "seek" => { let s = value.unwrap_or(0.0).max(0.0); v.pos = (s * v.sound.rate as f64).min(v.sound.frames() as f64); v.ended = false; }
            "volume" => v.volume = value.unwrap_or(1.0).clamp(0.0, 1.0) as f32,
            "loop" => v.looping = value.unwrap_or(0.0) != 0.0,
            _ => return Err("unknown".into()),
        }
        let wake = v.playing;
        drop(m);
        if wake { self.wake(); }
        Ok(())
    }
    pub fn states(&self, ids: &[u64]) -> Vec<State> {
        let m = self.mix.lock().unwrap();
        ids.iter().filter_map(|id| m.voices.get(id).map(|v| State {
            id: *id, position: v.pos / v.sound.rate.max(1) as f64, duration: v.sound.seconds(), playing: v.playing, ended: v.ended,
        })).collect()
    }
    /// The output thread: started on the first sound, holds the stream while anything plays.
    fn wake(&self) {
        let mut tx = self.tx.lock().unwrap();
        if let Some(t) = tx.as_ref() { if t.send(Cmd::Wake).is_ok() { return; } }
        let (t, rx) = channel::<Cmd>();
        let mix = self.mix.clone();
        let _ = std::thread::Builder::new().name("vx-player".into()).spawn(move || {
            let mut stream: Option<Stream> = None;
            let mut quiet_since: Option<Instant> = None;
            loop {
                match rx.recv_timeout(Duration::from_millis(500)) {
                    Ok(Cmd::Wake) | Err(std::sync::mpsc::RecvTimeoutError::Timeout) => {}
                    Err(_) => break,
                }
                let playing = mix.lock().map(|m| m.any_playing()).unwrap_or(false);
                if playing {
                    quiet_since = None;
                    if stream.is_none() {
                        match open(mix.clone()) { Ok(s) => stream = Some(s), Err(e) => eprintln!("vexyline: player: {e}") }
                    }
                } else if stream.is_some() {
                    let since = *quiet_since.get_or_insert_with(Instant::now);
                    if since.elapsed() > Duration::from_secs(4) { stream = None; quiet_since = None; }
                }
            }
        });
        let _ = t.send(Cmd::Wake);
        *tx = Some(t);
    }
}

fn open(mix: Arc<Mutex<Mix>>) -> Result<Stream, String> {
    let host = cpal::default_host();
    let dev = host.default_output_device().ok_or("no speakers")?;
    let def = dev.default_output_config().map_err(|e| e.to_string())?;
    let config: StreamConfig = def.config();
    let stream = match def.sample_format() {
        SampleFormat::I16 => out_stream::<i16>(&dev, &config, mix)?,
        SampleFormat::U16 => out_stream::<u16>(&dev, &config, mix)?,
        _ => out_stream::<f32>(&dev, &config, mix)?,
    };
    stream.play().map_err(|e| e.to_string())?;
    Ok(stream)
}

fn out_stream<T: SizedSample + cpal::FromSample<f32>>(dev: &cpal::Device, config: &StreamConfig, mix: Arc<Mutex<Mix>>) -> Result<Stream, String> {
    let channels = config.channels as usize;
    let rate = config.sample_rate;
    let mut buf: Vec<f32> = vec![];
    dev.build_output_stream::<T, _, _>(
        *config,
        move |data: &mut [T], _| {
            buf.resize(data.len(), 0.0);
            if let Ok(mut m) = mix.lock() { m.fill(&mut buf, channels, rate); } else { buf.iter_mut().for_each(|s| *s = 0.0); }
            for (d, s) in data.iter_mut().zip(buf.iter()) { *d = T::from_sample(*s); }
        },
        |e| eprintln!("vexyline: player: {e}"),
        None,
    ).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn wav(samples: &[i16], rate: u32, channels: u16) -> Vec<u8> {
        let data: Vec<u8> = samples.iter().flat_map(|s| s.to_le_bytes()).collect();
        let mut b = b"RIFF".to_vec();
        b.extend((36 + data.len() as u32).to_le_bytes());
        b.extend(b"WAVEfmt ");
        b.extend(16u32.to_le_bytes()); b.extend(1u16.to_le_bytes()); b.extend(channels.to_le_bytes());
        b.extend(rate.to_le_bytes()); b.extend((rate * channels as u32 * 2).to_le_bytes()); b.extend((channels * 2).to_le_bytes()); b.extend(16u16.to_le_bytes());
        b.extend(b"data"); b.extend((data.len() as u32).to_le_bytes()); b.extend(data);
        b
    }

    /// The app's own voice messages (16 kHz mono WAV) and its call sounds decode and play.
    #[test]
    fn a_voice_message_decodes_and_mixes() {
        let tone: Vec<i16> = (0..16000).map(|i| ((i as f32 * 0.1).sin() * 12000.0) as i16).collect();
        let s = decode(wav(&tone, 16000, 1)).unwrap();
        assert_eq!((s.rate, s.channels, s.frames()), (16000, 1, 16000));
        assert!((s.seconds() - 1.0).abs() < 1e-9);
        let p = Player::default();
        let (id, secs) = p.load(s);
        assert!((secs - 1.0).abs() < 1e-9);
        // Not playing: silence.
        let mut out = vec![0f32; 48000 * 2];
        p.mix.lock().unwrap().fill(&mut out, 2, 48000);
        assert!(out.iter().all(|x| *x == 0.0));
        p.mix.lock().unwrap().voices.get_mut(&id).unwrap().playing = true;
        // Half a second at 48 kHz stereo: sound on both sides, halfway through.
        let mut half = vec![0f32; 24000 * 2];
        p.mix.lock().unwrap().fill(&mut half, 2, 48000);
        assert!(half.iter().map(|x| x.abs()).fold(0f32, f32::max) > 0.3);
        assert_eq!(half[100], half[101], "mono → both sides");
        let st = p.states(&[id]);
        assert!((st[0].position - 0.5).abs() < 0.01, "{st:?}");
        // To the end: it ends by itself.
        let mut rest = vec![0f32; 30000 * 2];
        p.mix.lock().unwrap().fill(&mut rest, 2, 48000);
        let st = p.states(&[id]);
        assert!(st[0].ended && !st[0].playing);
        // Seek and volume.
        p.mix.lock().unwrap().voices.get_mut(&id).unwrap().ended = false;
        let mut m = p.mix.lock().unwrap();
        let v = m.voices.get_mut(&id).unwrap();
        v.pos = 8000.0; v.volume = 0.0; v.playing = true;
        let mut quiet = vec![0f32; 256];
        m.fill(&mut quiet, 2, 48000);
        assert!(quiet.iter().all(|x| *x == 0.0), "volume 0");
    }

    #[test]
    fn the_call_sounds_and_bad_files() {
        let dir = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../../assets/sounds");
        for f in ["call_mute.wav", "call_join.wav", "call_ring.mp3"] {
            let s = decode(std::fs::read(dir.join(f)).unwrap()).unwrap_or_else(|e| panic!("{f}: {e}"));
            assert!(s.seconds() > 0.2, "{f}");
        }
        assert!(decode(b"not a sound at all, just text".to_vec()).is_err());
        assert!(decode(vec![]).is_err());
        let stereo = decode(wav(&[1000, -1000, 2000, -2000], 8000, 2)).unwrap();
        assert_eq!((stereo.channels, stereo.frames()), (2, 2));
    }

    /// Round 138: the bytes arrive raw, or (postMessage IPC on Linux) as JSON — both read.
    #[test]
    fn bytes_arrive_raw_or_as_json() {
        use tauri::ipc::InvokeBody;
        assert_eq!(super::super::body_bytes(&InvokeBody::Raw(vec![1, 2, 255])).unwrap(), vec![1, 2, 255]);
        assert_eq!(super::super::body_bytes(&InvokeBody::Json(serde_json::json!([82, 73, 70, 70]))).unwrap(), b"RIFF".to_vec());
        assert_eq!(super::super::body_bytes(&InvokeBody::Json(serde_json::json!({ "1": 73, "0": 82 }))).unwrap(), b"RI".to_vec());
        assert!(super::super::body_bytes(&InvokeBody::Json(serde_json::json!([256]))).is_err());
        assert!(super::super::body_bytes(&InvokeBody::Json(serde_json::json!({ "id": 1 }))).is_err());
    }
}