//! VIDEO IN THE LINUX APP'S CALLS (round 135): the camera and the screen, sent as VP8; the others'
//! video received, decoded and shown. All in Rust, nothing to install: VP8 in pure Rust (vp8-encoder,
//! vp8-decoder — royalty-free, every browser and phone decodes it), cameras through V4L2 and screens
//! through the desktop's ScreenCast portal + PipeWire (or X11), via kessel-video.
//!
//! The webview shows frames as small JPEGs on a canvas (one raw channel, `rtc_video_sink`): at most
//! 15 a second per picture, no larger than it needs to be.
//!
//! Keyframes: every 2 s (camera) / 3 s (screen), and at once when another connection starts
//! carrying the picture; received video that can't be decoded asks its sender for one (PLI).

use super::engine::Engine;
use bytes::Bytes;
use kessel_video::{CaptureConstraints, FrameBuffer, FrameSource, PixelFormat, Planes, ScreenSelection, SourceEvent, VideoBackend, VideoFrame};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, Instant};

/// What is being captured.
#[derive(Debug, Clone)]
pub enum Kind { Camera(Option<String>), Screen }

impl Kind {
    /// Largest picture sent, frames a second, bits a second, a keyframe every N frames
    /// (round 137: HD camera, full-HD screens — text stays sharp; Pace lowers it when this computer
    /// can't keep up, and keyframe requests from viewers are answered at once).
    pub fn plan(&self) -> (u32, u32, u32, u32, u32) {
        match self {
            Kind::Camera(_) => (1280, 720, 30, 1_800_000, 90),
            Kind::Screen => (1920, 1080, 15, 2_500_000, 75),
        }
    }
}

fn backend() -> Result<Arc<dyn VideoBackend>, String> {
    static B: OnceLock<Result<Arc<dyn VideoBackend>, String>> = OnceLock::new();
    B.get_or_init(|| kessel_video::system(Default::default()).map_err(|e| e.to_string())).clone()
}

/// The cameras this computer has: (id, name).
pub fn cameras() -> Vec<(String, String)> {
    backend().map(|b| b.cameras().into_iter().map(|c| (c.id, c.name)).collect()).unwrap_or_default()
}

/// `w × h` made to fit in `max_w × max_h`, aspect kept, even sides (I420 and VP8 like them even).
pub fn fit(w: u32, h: u32, max_w: u32, max_h: u32) -> (u32, u32) {
    if w == 0 || h == 0 { return (2, 2); }
    let s = (max_w as f64 / w as f64).min(max_h as f64 / h as f64).min(1.0);
    let even = |v: f64| ((v.round() as u32) & !1).max(2);
    (even(w as f64 * s), even(h as f64 * s))
}

/// A tight I420 buffer → a frame.
pub fn i420_frame(buf: Vec<u8>, w: u32, h: u32) -> Option<VideoFrame> {
    let planes = Planes::tight(PixelFormat::I420, w, h, buf).ok()?;
    VideoFrame::from_planes(planes, w, h, 0).ok()
}

/// Any frame → a tight I420 buffer of `w × h` (scaled and converted as needed).
pub fn to_i420(frame: &VideoFrame, w: u32, h: u32) -> Option<Vec<u8>> {
    let f = kessel_video::convert(frame, w, h, PixelFormat::I420).ok()?;
    let FrameBuffer::Planes(p) = &f.buffer else { return None };
    let (cw, ch) = (w.div_ceil(2) as usize, h.div_ceil(2) as usize);
    let mut out = Vec::with_capacity(w as usize * h as usize + 2 * cw * ch);
    let rows = |i: usize, width: usize, height: usize, out: &mut Vec<u8>| {
        let stride = p.strides[i] as usize;
        for r in 0..height {
            let at = p.offsets[i] + r * stride;
            out.extend_from_slice(p.data.get(at..at + width)?);
        }
        Some(())
    };
    rows(0, w as usize, h as usize, &mut out)?;
    rows(1, cw, ch, &mut out)?;
    rows(2, cw, ch, &mut out)?;
    Some(out)
}

/// How long to wait between pictures shown at this size: small tiles 30 a second, a big stage 20,
/// full HD 15 (each is a JPEG made here and drawn there). Pure — tested.
pub fn show_every(w: u32, h: u32) -> Duration {
    let area = w as u64 * h as u64;
    Duration::from_millis(if area <= 640 * 480 { 33 } else if area <= 1280 * 720 { 50 } else { 66 })
}

/// The box a view of this picture needs (its size on screen in device pixels), within full HD;
/// unknown → a tile's. Pure — tested.
pub fn view_box(asked: Option<(u32, u32)>) -> (u32, u32) {
    match asked { Some((w, h)) if w >= 16 && h >= 16 => (w.min(1920), h.min(1080)), _ => (640, 480) }
}

/// Encoding speed decides the size sent (round 137): over budget for a while → a step smaller;
/// well under for longer → a step back up. Never stutters on a slow computer, never stays small on
/// a fast one. Pure — tested.
#[derive(Debug, Clone)]
pub struct Pace { budget_ms: f64, avg: f64, over: u32, under: u32, pub step: usize }
pub const SCALES: [f64; 4] = [1.0, 0.75, 0.5, 0.35];
impl Pace {
    pub fn new(fps: u32) -> Self { Self { budget_ms: 1000.0 / fps.max(1) as f64 * 0.7, avg: 0.0, over: 0, under: 0, step: 0 } }
    pub fn scale(&self) -> f64 { SCALES[self.step] }
    /// One frame took `ms` to encode. → true when the size changes.
    pub fn took(&mut self, ms: f64) -> bool {
        self.avg = if self.avg == 0.0 { ms } else { self.avg * 0.85 + ms * 0.15 };
        if self.avg > self.budget_ms { self.over += 1; self.under = 0; } else if self.avg < self.budget_ms * 0.4 { self.under += 1; self.over = 0; } else { self.over = 0; self.under = 0; }
        if self.over >= 15 && self.step + 1 < SCALES.len() { self.step += 1; self.over = 0; self.avg = 0.0; return true; }
        if self.under >= 120 && self.step > 0 { self.step -= 1; self.under = 0; self.avg = 0.0; return true; }
        false
    }
}

/// A frame → a JPEG no larger than `max_w × max_h`, for the webview.
pub fn to_jpeg(frame: &VideoFrame, max_w: u32, max_h: u32) -> Option<Vec<u8>> {
    let (w, h) = fit(frame.width, frame.height, max_w, max_h);
    let rgba = kessel_video::convert(frame, w, h, PixelFormat::Rgba).ok()?;
    let FrameBuffer::Planes(p) = &rgba.buffer else { return None };
    let stride = p.strides[0] as usize;
    let mut tight = Vec::with_capacity(w as usize * h as usize * 4);
    for r in 0..h as usize {
        let at = p.offsets[0] + r * stride;
        tight.extend_from_slice(p.data.get(at..at + w as usize * 4)?);
    }
    let mut out = Vec::with_capacity(tight.len() / 10);
    // Sharper for big pictures (a shared screen's text), lighter for tiles.
    let q = if w as u64 * h as u64 > 640 * 480 { 85 } else { 78 };
    let enc = jpeg_encoder::Encoder::new(&mut out, q);
    enc.encode(&tight, w as u16, h as u16, jpeg_encoder::ColorType::Rgba).ok()?;
    Some(out)
}

/// The sender side, given frames: one VP8 stream, remade when the picture's size changes.
pub struct Sender { enc: Option<(vp8_encoder::Encoder, u32, u32)>, fps: u32, bitrate: u32, key_every: u32, n: u32 }

impl Sender {
    pub fn new(fps: u32, bitrate: u32, key_every: u32) -> Self { Self { enc: None, fps, bitrate, key_every, n: 0 } }
    /// A tight I420 picture → one VP8 frame (None: skipped by rate control). `key` forces a keyframe.
    pub fn encode(&mut self, i420: &[u8], w: u32, h: u32, key: bool) -> Option<(Bytes, bool)> {
        if !matches!(&self.enc, Some((_, ew, eh)) if *ew == w && *eh == h) {
            let cfg = vp8_encoder::EncoderConfig::new(w, h, self.fps, self.bitrate);
            self.enc = Some((vp8_encoder::Encoder::new(cfg).ok()?, w, h));
            self.n = 0;
        }
        let (enc, _, _) = self.enc.as_mut()?;
        let pic = vp8_encoder::Picture::from_i420(i420, w, h)?;
        let force = key || self.n % self.key_every == 0;
        self.n = self.n.wrapping_add(1);
        enc.encode(&pic, force).ok().flatten().map(|f| (Bytes::from(f.data), f.keyframe))
    }
}

/// A running capture: dropping it stops it (and lets the device go).
pub struct Capture { stop: Arc<AtomicBool>, thread: Option<std::thread::JoinHandle<()>> }
impl Drop for Capture {
    fn drop(&mut self) {
        self.stop.store(true, Ordering::Relaxed);
        if let Some(t) = self.thread.take() { let _ = t.join(); }
    }
}

/// Picks the screen: the desktop's own picker (portal), else X11's first screen. Blocks until chosen.
fn pick_screen(b: &Arc<dyn VideoBackend>) -> Result<ScreenSelection, String> {
    let (tx, rx) = std::sync::mpsc::channel();
    let mut opts = kessel_video::PickOptions::default();
    opts.displays = true;
    opts.windows = true;
    b.pick_screen(opts, Box::new(move |r| { let _ = tx.send(r); }));
    match rx.recv_timeout(Duration::from_secs(300)) {
        Ok(Ok(s)) => Ok(s),
        Ok(Err(kessel_video::VideoError::NotFound)) => Err("cancelled".into()),
        Ok(Err(e)) => match b.screen_sources() {
            Ok(list) if !list.is_empty() => Ok(ScreenSelection::Listed(list[0].id.clone())),
            _ => Err(e.to_string()),
        },
        Err(_) => Err("no answer from the screen picker".into()),
    }
}

/// Starts capturing `kind` as the picture `id`: frames → VP8 → the connections carrying `id`, and
/// small previews to the webview. Returns once the device is open (or why it couldn't be).
pub fn start(engine: Arc<Engine>, id: String, kind: Kind) -> Result<Capture, String> {
    let b = backend()?;
    let (max_w, max_h, fps, bitrate, key_every) = kind.plan();
    let mut c = CaptureConstraints::default();
    c.max_width = Some(max_w);
    c.max_height = Some(max_h);
    c.fps = Some(fps);
    let (wtx, wrx) = std::sync::mpsc::channel::<()>();
    let wake: kessel_video::Wake = Arc::new(move || { let _ = wtx.send(()); });
    let src: Box<dyn FrameSource> = match &kind {
        Kind::Camera(dev) => b.open_camera(dev.as_deref(), c, wake).map_err(|e| e.to_string())?,
        Kind::Screen => { let sel = pick_screen(&b)?; b.open_screen(&sel, c, wake).map_err(|e| e.to_string())? }
    };
    let stop = Arc::new(AtomicBool::new(false));
    let s2 = stop.clone();
    let screen = matches!(kind, Kind::Screen);
    let thread = std::thread::Builder::new().name("vx-call-video".into()).spawn(move || {
        let mut src = src;
        let mut sender = Sender::new(fps, bitrate, key_every);
        let mut pace = Pace::new(fps);
        let mut last_preview = Instant::now() - Duration::from_secs(1);
        let dur = Duration::from_millis(1000 / fps as u64);
        while !s2.load(Ordering::Relaxed) {
            let _ = wrx.recv_timeout(Duration::from_millis(100));
            while let Some(ev) = src.try_event() {
                if matches!(ev, SourceEvent::Ended(_) | SourceEvent::Error(_)) {
                    engine.video_ended(&id);
                    return;
                }
            }
            // Only the newest frame matters (a late one is not worth sending).
            let mut newest = None;
            while let Some(f) = src.try_recv() { newest = Some(f); }
            let Some(frame) = newest else { continue };
            let k = pace.scale();
            let (w, h) = fit(frame.width, frame.height, (max_w as f64 * k) as u32, (max_h as f64 * k) as u32);
            if engine.video_wanted(&id) {
                let t0 = Instant::now();
                if let Some(i420) = to_i420(&frame, w, h) {
                    if let Some((data, _key)) = sender.encode(&i420, w, h, engine.take_keyframe(&id)) {
                        engine.send_video(&id, data, dur);
                    }
                }
                pace.took(t0.elapsed().as_secs_f64() * 1000.0);
            }
            // Your own picture, as big as its view (your screen: a glance is enough).
            let (vw, vh) = view_box(engine.view_of(&id));
            let every = if screen { Duration::from_millis(500) } else { show_every(vw, vh) };
            if engine.has_video_sink() && last_preview.elapsed() >= every {
                last_preview = Instant::now();
                if let Some(jpg) = to_jpeg(&frame, vw, vh) { engine.show_frame(&id, &jpg); }
            }
        }
    }).map_err(|e| e.to_string())?;
    Ok(Capture { stop, thread: Some(thread) })
}

/// Received video, one per remote video track: RTP → VP8 frames → pictures → the webview.
pub struct Receiver { dec: vp8_decoder::Decoder, last_shown: Option<Instant>, pub shown: u64, pub decoded: u64 }

impl Default for Receiver { fn default() -> Self { Self::new() } }

impl Receiver {
    pub fn new() -> Self {
        let mut dec = vp8_decoder::Decoder::new();
        dec.set_max_pixels(1920 * 1088);   // a hostile stream can't make it allocate more
        Self { dec, last_shown: None, shown: 0, decoded: 0 }
    }
    /// One VP8 frame. → Ok(a JPEG to show, if it's time and someone looks) or Err(a keyframe is needed).
    /// `view`: the size it is shown at (round 137 — a shared screen on the stage at full resolution).
    pub fn frame(&mut self, data: &[u8], look: bool, view: (u32, u32)) -> Result<Option<Vec<u8>>, ()> {
        match self.dec.decode(data) {
            Ok(Some(pic)) => {
                self.decoded += 1;
                let due = self.last_shown.is_none_or(|t| t.elapsed() >= show_every(view.0, view.1));
                if !look || !due { return Ok(None); }
                let (w, h) = (pic.width, pic.height);
                let frame = i420_frame(pic.to_i420(), w, h).ok_or(())?;
                self.last_shown = Some(Instant::now());
                self.shown += 1;
                Ok(to_jpeg(&frame, view.0, view.1))
            }
            Ok(None) => Ok(None),
            Err(_) => Err(()),
        }
    }
}

/// Is this VP8 frame a keyframe? (The frame tag's first bit: 0 = key.) Pure — tested.
pub fn is_vp8_keyframe(frame: &[u8]) -> bool { frame.first().is_some_and(|b| b & 1 == 0) }

/// What a decoding thread hands back.
pub enum Decoded { Show(Vec<u8>), WantKey }

/// DECODING OFF THE ASYNC RUNTIME (round 137's "next", done in round 139): a 1080p screen decoded and
/// turned into JPEGs on a tokio worker held up every other call task (audio included) on a slow
/// machine. Each remote picture now has its own thread; the network side only hands it frames. When it
/// falls behind (`push` → false: the queue is full) frames are dropped up to the next keyframe — a
/// frozen moment, never a smeared picture or a growing delay.
pub struct DecodeWorker {
    tx: Option<std::sync::mpsc::SyncSender<Vec<u8>>>,
    skip: std::sync::Arc<std::sync::atomic::AtomicBool>,
    handle: Option<std::thread::JoinHandle<u64>>,
}

pub const DECODE_QUEUE: usize = 24;

impl DecodeWorker {
    /// `look()`: (is anyone looking, the size it is shown at); `out`: a JPEG to show, or "a keyframe, please".
    pub fn start(look: impl Fn() -> (bool, (u32, u32)) + Send + 'static, out: impl Fn(Decoded) + Send + 'static) -> Self {
        use std::sync::atomic::Ordering;
        let (tx, rx) = std::sync::mpsc::sync_channel::<Vec<u8>>(DECODE_QUEUE);
        let skip = std::sync::Arc::new(std::sync::atomic::AtomicBool::new(false));
        let skip2 = skip.clone();
        let handle = std::thread::Builder::new().name("vx-video-decode".into()).spawn(move || {
            let mut r = Receiver::new();
            while let Ok(data) = rx.recv() {
                if skip2.load(Ordering::Relaxed) {
                    if !is_vp8_keyframe(&data) { continue; }
                    skip2.store(false, Ordering::Relaxed);
                }
                let (shown, view) = look();
                match r.frame(&data, shown, view) {
                    Ok(Some(jpg)) => out(Decoded::Show(jpg)),
                    Ok(None) => {}
                    Err(()) => out(Decoded::WantKey),
                }
                if r.decoded == 0 { out(Decoded::WantKey); }
            }
            r.decoded
        }).ok();
        Self { tx: Some(tx), skip, handle }
    }
    /// A frame to decode. → false when it had to be dropped (the thread is behind): ask for a keyframe.
    pub fn push(&self, data: Vec<u8>) -> bool {
        let Some(tx) = &self.tx else { return false };
        match tx.try_send(data) {
            Ok(()) => true,
            Err(_) => { self.skip.store(true, std::sync::atomic::Ordering::Relaxed); false }
        }
    }
    /// Stop and wait for the thread. → how many frames it decoded (tests).
    pub fn finish(mut self) -> u64 {
        self.tx = None;
        self.handle.take().and_then(|h| h.join().ok()).unwrap_or(0)
    }
}

impl Drop for DecodeWorker {
    fn drop(&mut self) { self.tx = None; }   // the thread ends once its queue is empty
}

/// Who listens for pictures in the webview: (picture id, JPEG).
pub type FrameSink = Arc<dyn Fn(&str, &[u8]) + Send + Sync>;

/// One message on the frame channel: [id length][id][JPEG] (pure — tested).
pub fn frame_message(id: &str, jpeg: &[u8]) -> Vec<u8> {
    let key = &id.as_bytes()[..id.len().min(255)];
    let mut out = Vec::with_capacity(1 + key.len() + jpeg.len());
    out.push(key.len() as u8);
    out.extend_from_slice(key);
    out.extend_from_slice(jpeg);
    out
}

/// The captures running, by picture id.
#[derive(Default)]
pub struct Captures(pub Mutex<std::collections::HashMap<String, Capture>>);

#[cfg(test)]
mod tests {
    use super::*;

    fn gradient(w: u32, h: u32, t: u32) -> Vec<u8> {
        let (cw, ch) = (w.div_ceil(2), h.div_ceil(2));
        let mut b = vec![0u8; (w * h + 2 * cw * ch) as usize];
        for y in 0..h { for x in 0..w { b[(y * w + x) as usize] = ((x + y + t * 4) % 256) as u8; } }
        for i in (w * h) as usize..b.len() { b[i] = 128; }
        b
    }

    #[test]
    fn pictures_fit_their_box_with_even_sides() {
        assert_eq!(fit(1920, 1080, 640, 480), (640, 360));
        assert_eq!(fit(640, 480, 640, 480), (640, 480));
        assert_eq!(fit(320, 240, 640, 480), (320, 240), "never made larger");
        assert_eq!(fit(1001, 999, 640, 480), (480, 480));
        assert_eq!(fit(0, 10, 640, 480), (2, 2));
    }

    #[test]
    fn vp8_out_and_back_in_and_shown_as_jpeg() {
        let (w, h) = (320, 240);
        let mut s = Sender::new(24, 500_000, 48);
        let mut r = Receiver::new();
        // Encoded first, then received back to back (faster than 15 a second).
        let frames: Vec<(Bytes, bool)> = (0..30).map(|t| s.encode(&gradient(w, h, t), w, h, false).expect("a frame")).collect();
        assert_eq!(frames.iter().filter(|f| f.1).count(), 1, "one keyframe at the start");
        let mut shown = 0;
        for (data, _) in &frames {
            if let Ok(Some(jpg)) = r.frame(data, true, (640, 480)) {
                assert_eq!(&jpg[..2], &[0xFF, 0xD8], "a JPEG");
                shown += 1;
            }
        }
        assert_eq!(r.decoded, 30, "every frame decodes");
        assert!(shown >= 1 && shown < 30, "shown at most 15 a second ({shown})");
        // Not looked at: decoded (references kept) but no JPEG made.
        let (d, _) = s.encode(&gradient(w, h, 50), w, h, false).unwrap();
        std::thread::sleep(Duration::from_millis(70));
        assert_eq!(r.frame(&d, false, (640, 480)), Ok(None));
        // Asked for: the next is a keyframe.
        let (_, key) = s.encode(&gradient(w, h, 99), w, h, true).unwrap();
        assert!(key);
        // A receiver that joins mid-stream needs a keyframe first.
        let mut late = Receiver::new();
        let (inter, key) = s.encode(&gradient(w, h, 100), w, h, false).unwrap();
        assert!(!key);
        assert!(late.frame(&inter, true, (640, 480)).is_err(), "can't start from an interframe: ask for a keyframe");
        // A changed size makes a new stream, starting with a keyframe.
        let (_, key) = s.encode(&gradient(160, 120, 1), 160, 120, false).unwrap();
        assert!(key);
    }

    #[test]
    fn decoding_runs_on_its_own_thread_and_skips_to_a_keyframe_when_behind() {
        use std::sync::{Arc, Mutex};
        let (w, h) = (320, 240);
        let mut s = Sender::new(24, 500_000, 48);
        let frames: Vec<(Bytes, bool)> = (0..12).map(|t| s.encode(&gradient(w, h, t), w, h, false).expect("a frame")).collect();
        assert!(is_vp8_keyframe(&frames[0].0) && !is_vp8_keyframe(&frames[1].0), "the frame tag tells a keyframe");
        let got: Arc<Mutex<(u32, u32)>> = Arc::new(Mutex::new((0, 0)));   // (shown, keyframe asks)
        let g = got.clone();
        let worker = DecodeWorker::start(|| (true, (640, 480)), move |d| { let mut x = g.lock().unwrap(); match d { Decoded::Show(j) => { assert_eq!(&j[..2], &[0xFF, 0xD8]); x.0 += 1; } Decoded::WantKey => x.1 += 1 } });
        for (f, _) in &frames { assert!(worker.push(f.to_vec())); }
        assert_eq!(worker.finish(), 12, "every frame decoded on the worker");
        assert!(got.lock().unwrap().0 >= 1, "and shown");
        assert_eq!(got.lock().unwrap().1, 0, "nothing to ask for");
        // Joining mid-stream: interframes first → it asks for a keyframe.
        let g2 = Arc::new(Mutex::new(0u32));
        let g3 = g2.clone();
        let late = DecodeWorker::start(|| (true, (640, 480)), move |d| if let Decoded::WantKey = d { *g3.lock().unwrap() += 1; });
        late.push(frames[3].0.to_vec());
        late.finish();
        assert!(*g2.lock().unwrap() >= 1, "an interframe with nothing before it: a keyframe is asked for");
        // A full queue: dropped (→ false) and everything up to the next keyframe is skipped.
        let slow = DecodeWorker::start(|| { std::thread::sleep(Duration::from_millis(30)); (true, (640, 480)) }, |_| {});
        let dropped = (0..(DECODE_QUEUE * 3)).filter(|i| !slow.push(frames[i % 12].0.to_vec())).count();
        assert!(dropped > 0, "a thread that is behind drops frames rather than queueing a delay");
        drop(slow);
    }

    #[test]
    fn garbage_is_refused_not_crashed_on() {
        let mut r = Receiver::new();
        assert!(r.frame(&[0x10, 0x02, 0x00, 0x9d, 0x01, 0x2a, 0xff, 0xff, 0xff, 0xff], true, (640, 480)).is_err());
        assert!(r.frame(&[], true, (640, 480)).is_err());
    }

    #[test]
    fn pictures_are_sized_to_their_view_and_paced_to_the_computer() {
        assert_eq!(view_box(None), (640, 480));
        assert_eq!(view_box(Some((3840, 2160))), (1920, 1080), "within full HD");
        assert_eq!(view_box(Some((4, 4))), (640, 480), "a view not laid out yet");
        assert_eq!(show_every(320, 180), Duration::from_millis(33));
        assert_eq!(show_every(1280, 720), Duration::from_millis(50));
        assert_eq!(show_every(1920, 1080), Duration::from_millis(66));
        // A slow computer steps down after ~15 slow frames; a fast one comes back up, slowly.
        let mut p = Pace::new(30);
        let mut changed = 0;
        for _ in 0..40 { if p.took(40.0) { changed += 1; } }
        assert!(p.step >= 1 && changed >= 1, "{p:?}");
        let low = p.step;
        for _ in 0..100 { p.took(2.0); }
        assert_eq!(p.step, low, "not before about four seconds of easy frames");
        for _ in 0..60 { p.took(2.0); }
        assert_eq!(p.step, low - 1);
        let mut fast = Pace::new(30);
        for _ in 0..500 { fast.took(5.0); }
        assert_eq!(fast.step, 0, "full size when it keeps up");
        assert_eq!(Kind::Camera(None).plan().0, 1280, "HD camera");
        assert_eq!(Kind::Screen.plan().0, 1920, "full-HD screens");
    }

    #[test]
    fn frame_messages_carry_their_picture_id() {
        let m = frame_message("pc1/3", &[0xFF, 0xD8, 1]);
        assert_eq!(m[0], 5);
        assert_eq!(&m[1..6], b"pc1/3");
        assert_eq!(&m[6..], &[0xFF, 0xD8, 1]);
    }
}
