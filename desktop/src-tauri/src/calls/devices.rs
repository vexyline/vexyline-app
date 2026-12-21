//! The computer's microphone and speakers for calls (round 134), through cpal (ALSA — PipeWire and
//! PulseAudio answer it). A stream can't move between threads, so one thread holds them and is told
//! what to open and close. Whatever rate and channels a device wants, everything past this file is
//! 48 kHz mono (audio.rs).
//!
//! The microphone is opened only while unmuted, like on the phones (mediaEngine: "muted = no
//! microphone open"); the speakers while a call has a connection.

use super::audio::{downmix, upmix_into, Resampler, FRAME, RATE};
use super::engine::{run_mic, Engine};
use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};
use cpal::{SampleFormat, SizedSample, Stream, StreamConfig};
use std::sync::mpsc::{channel, sync_channel, Sender, SyncSender};
use std::sync::{Arc, Mutex};

enum Cmd { Speakers(bool), Mic(bool, SyncSender<Result<(), String>>), Reopen, Quit }

/// Round 139: which microphone and speakers (cpal device ids, as `DeviceId`'s text); None = the system's.
#[derive(Default, Clone, Debug, PartialEq)]
pub struct Choice { pub input: Option<String>, pub output: Option<String> }

/// The device asked for, or the system's default when there is no choice or it is gone (unplugged).
fn device_for(host: &cpal::Host, id: Option<&str>, input: bool) -> Option<cpal::Device> {
    if let Some(id) = id.and_then(|s| s.parse::<cpal::DeviceId>().ok()) {
        if let Some(d) = host.device_by_id(&id) { return Some(d); }
    }
    if input { host.default_input_device() } else { host.default_output_device() }
}

/// Round 181: ALSA's "null" device ("Discard all samples (playback) or generate zero samples (capture)")
/// was offered as a microphone and as speakers — choosing it silences a call. `id` is cpal's
/// `host:device` text, e.g. `alsa:null`.
pub fn offered(id: &str) -> bool {
    id.split_once(':').map(|(_, dev)| dev) != Some("null")
}

/// The computer's microphones and speakers: [{ id, name }] each, and which are in use. For Settings → Calls.
pub fn list(choice: &Choice) -> serde_json::Value {
    let host = cpal::default_host();
    let of = |it: Option<Box<dyn Iterator<Item = cpal::Device>>>| -> Vec<serde_json::Value> {
        it.map(|devs| devs.filter_map(|d| {
            let id = d.id().ok()?.to_string();
            if !offered(&id) { return None; }
            let name = d.description().map(|x| x.to_string()).unwrap_or_else(|_| d.to_string());
            Some(serde_json::json!({ "id": id, "name": name }))
        }).take(64).collect()).unwrap_or_default()
    };
    let inputs = of(host.input_devices().ok().map(|x| Box::new(x) as Box<dyn Iterator<Item = cpal::Device>>));
    let outputs = of(host.output_devices().ok().map(|x| Box::new(x) as Box<dyn Iterator<Item = cpal::Device>>));
    serde_json::json!({ "inputs": inputs, "outputs": outputs, "input": choice.input, "output": choice.output })
}

/// The thread that holds the streams.
pub struct Devices { tx: Sender<Cmd>, choice: Arc<Mutex<Choice>> }

impl Devices {
    pub fn start(engine: Arc<Engine>, on_error: Arc<dyn Fn(String) + Send + Sync>) -> Self {
        let (tx, rx) = channel::<Cmd>();
        let choice = Arc::new(Mutex::new(Choice::default()));
        let chosen = choice.clone();
        std::thread::Builder::new().name("vx-call-audio".into()).spawn(move || {
            let mut speakers: Option<Stream> = None;
            let mut mic: Option<(Stream, SyncSender<Vec<f32>>)> = None;
            let pick = || chosen.lock().unwrap().clone();
            while let Ok(cmd) = rx.recv() {
                match cmd {
                    // Another device chosen while in use: closed and opened again on the new one.
                    Cmd::Reopen => {
                        if speakers.is_some() {
                            speakers = None;
                            match open_speakers(&engine, pick().output.as_deref()) { Ok(s) => speakers = Some(s), Err(e) => on_error(format!("speakers: {e}")) }
                        }
                        if mic.is_some() {
                            mic = None;
                            match open_mic(&engine, pick().input.as_deref()) { Ok(m) => mic = Some(m), Err(e) => on_error(format!("microphone: {e}")) }
                        }
                    }
                    Cmd::Speakers(true) if speakers.is_none() => match open_speakers(&engine, pick().output.as_deref()) {
                        Ok(s) => speakers = Some(s),
                        Err(e) => on_error(format!("speakers: {e}")),
                    },
                    Cmd::Speakers(false) => { speakers = None; engine.far_end.lock().unwrap().clear(); }
                    Cmd::Speakers(true) => {}
                    Cmd::Mic(true, reply) => {
                        if mic.is_none() {
                            match open_mic(&engine, pick().input.as_deref()) { Ok(m) => { mic = Some(m); let _ = reply.send(Ok(())); } Err(e) => { let _ = reply.send(Err(e)); } }
                        } else { let _ = reply.send(Ok(())); }
                    }
                    Cmd::Mic(false, reply) => { mic = None; let _ = reply.send(Ok(())); }
                    Cmd::Quit => break,
                }
            }
        }).expect("audio thread");
        Self { tx, choice }
    }
    /// The microphone and speakers to use (None: the system's); streams already open move over.
    pub fn choose(&self, c: Choice) {
        let changed = { let mut cur = self.choice.lock().unwrap(); let ch = *cur != c; *cur = c; ch };
        if changed { let _ = self.tx.send(Cmd::Reopen); }
    }
    pub fn choice(&self) -> Choice { self.choice.lock().unwrap().clone() }
    pub fn speakers(&self, on: bool) { let _ = self.tx.send(Cmd::Speakers(on)); }
    /// Opens (or closes) the microphone; → once it is (or why it could not be).
    pub fn mic(&self, on: bool) -> Result<(), String> {
        let (r, rx) = sync_channel(1);
        self.tx.send(Cmd::Mic(on, r)).map_err(|_| "audio thread gone".to_string())?;
        rx.recv_timeout(std::time::Duration::from_secs(5)).map_err(|_| "the microphone did not answer".to_string())?
    }
}

impl Drop for Devices { fn drop(&mut self) { let _ = self.tx.send(Cmd::Quit); } }

/// 48 kHz if the device does it (no conversion), else its own rate; f32 or i16 samples.
fn pick(configs: Vec<cpal::SupportedStreamConfigRange>, default: cpal::SupportedStreamConfig) -> (StreamConfig, SampleFormat) {
    let good = |f: SampleFormat| matches!(f, SampleFormat::F32 | SampleFormat::I16);
    for want in [SampleFormat::F32, SampleFormat::I16] {
        for c in &configs {
            if c.sample_format() == want && c.min_sample_rate() <= RATE && c.max_sample_rate() >= RATE && c.channels() <= 2 {
                let s = c.clone().with_sample_rate(RATE);
                return (s.config(), want);
            }
        }
    }
    let fmt = if good(default.sample_format()) { default.sample_format() } else { SampleFormat::F32 };
    (default.config(), fmt)
}

fn open_speakers(engine: &Arc<Engine>, id: Option<&str>) -> Result<Stream, String> {
    let host = cpal::default_host();
    let dev = device_for(&host, id, false).ok_or("no speakers")?;
    let configs: Vec<_> = dev.supported_output_configs().map_err(|e| e.to_string())?.collect();
    let (config, fmt) = pick(configs, dev.default_output_config().map_err(|e| e.to_string())?);
    let stream = match fmt {
        SampleFormat::I16 => speakers_stream::<i16>(&dev, &config, engine)?,
        _ => speakers_stream::<f32>(&dev, &config, engine)?,
    };
    stream.play().map_err(|e| e.to_string())?;
    Ok(stream)
}

fn speakers_stream<T: SizedSample + cpal::FromSample<f32>>(dev: &cpal::Device, config: &StreamConfig, engine: &Arc<Engine>) -> Result<Stream, String> {
    let channels = config.channels as usize;
    let rate = config.sample_rate;
    let mixer = engine.mixer.clone();
    let far = engine.far_end.clone();
    let mut resample = Resampler::new(RATE, rate);
    let mut pending: Vec<f32> = vec![];
    let mut mono48 = vec![0f32; FRAME];
    let mut mono: Vec<f32> = vec![];
    let mut inter: Vec<f32> = vec![];
    dev.build_output_stream::<T, _, _>(
        *config,
        move |data: &mut [T], _| {
            let frames = data.len() / channels;
            // Enough mixed sound at the device's rate for this callback.
            while pending.len() < frames {
                mixer.lock().map(|mut m| m.fill(&mut mono48, 1.0)).ok();
                if let Ok(mut q) = far.lock() {
                    q.extend(mono48.iter().copied());
                    let over = q.len().saturating_sub(RATE as usize / 2);
                    if over > 0 { q.drain(..over); }
                }
                resample.process(&mono48, &mut pending);
            }
            mono.clear();
            mono.extend(pending.drain(..frames));
            inter.resize(frames * channels, 0.0);
            upmix_into(&mono, channels, &mut inter);
            for (d, s) in data.iter_mut().zip(inter.iter()) { *d = T::from_sample(*s); }
        },
        |e| eprintln!("vexyline: speakers: {e}"),
        None,
    ).map_err(|e| e.to_string())
}

fn open_mic(engine: &Arc<Engine>, id: Option<&str>) -> Result<(Stream, SyncSender<Vec<f32>>), String> {
    let host = cpal::default_host();
    let dev = device_for(&host, id, true).ok_or("no microphone")?;
    let configs: Vec<_> = dev.supported_input_configs().map_err(|e| e.to_string())?.collect();
    let (config, fmt) = pick(configs, dev.default_input_config().map_err(|e| e.to_string())?);
    // The processing thread: ~1 s of room, then the oldest is dropped rather than the device stalled.
    let (tx, rx) = sync_channel::<Vec<f32>>(100);
    let e2 = engine.clone();
    std::thread::Builder::new().name("vx-call-mic".into()).spawn(move || run_mic(e2, rx)).map_err(|e| e.to_string())?;
    let stream = match fmt {
        SampleFormat::I16 => mic_stream::<i16>(&dev, &config, tx.clone())?,
        _ => mic_stream::<f32>(&dev, &config, tx.clone())?,
    };
    stream.play().map_err(|e| e.to_string())?;
    Ok((stream, tx))
}

fn mic_stream<T: SizedSample>(dev: &cpal::Device, config: &StreamConfig, tx: SyncSender<Vec<f32>>) -> Result<Stream, String>
where f32: cpal::FromSample<T> {
    let channels = config.channels as usize;
    let resample = Mutex::new(Resampler::new(config.sample_rate, RATE));
    dev.build_input_stream::<T, _, _>(
        *config,
        move |data: &[T], _| {
            let f: Vec<f32> = data.iter().map(|s| <f32 as cpal::FromSample<T>>::from_sample_(*s)).collect();
            let mono = downmix(&f, channels);
            let mut out = Vec::with_capacity(mono.len() + 8);
            if let Ok(mut r) = resample.lock() { r.process(&mono, &mut out); }
            let _ = tx.try_send(out);
        },
        |e| eprintln!("vexyline: microphone: {e}"),
        None,
    ).map_err(|e| e.to_string())
}

#[cfg(test)]
mod choice_tests {
    use super::*;
    #[test]
    fn devices_are_listed_and_a_missing_choice_falls_back() {
        // No sound card here: empty lists, never a panic; the shape the settings screen reads.
        let v = list(&Choice { input: Some("alsa:nothing".into()), output: None });
        assert!(v["inputs"].is_array() && v["outputs"].is_array());
        assert_eq!(v["input"], "alsa:nothing");
        assert!(v["output"].is_null());
        // A chosen device that is gone (or an id that doesn't parse): the system's default instead.
        let host = cpal::default_host();
        let want = host.default_input_device().map(|d| d.id().ok().map(|i| i.to_string()));
        let got = device_for(&host, Some("not an id at all"), true).map(|d| d.id().ok().map(|i| i.to_string()));
        assert_eq!(got, want);
        // The list never carries ALSA's "null" device (here: often the only one there is).
        assert!(v["inputs"].as_array().unwrap().iter().chain(v["outputs"].as_array().unwrap()).all(|d| d["id"] != "alsa:null"));
    }

    #[test]
    fn the_null_device_is_not_offered() {
        assert!(!offered("alsa:null"));
        assert!(offered("alsa:default"));
        assert!(offered("alsa:hw:0,0"));
        assert!(offered("alsa:sysdefault:CARD=PCH"));
    }
}
