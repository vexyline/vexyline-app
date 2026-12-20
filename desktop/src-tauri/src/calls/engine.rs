//! THE CALL ENGINE OF THE LINUX APP (round 134). WebKitGTK is built without WebRTC on most
//! distributions, so the call screen's peer connections run here, in Rust (webrtc-rs), and the
//! web side drives them through a stand-in for RTCPeerConnection (src/platform/desktop/nativeRtc.js).
//! The rules of a call — who offers, perfect negotiation, mute — stay in mediaEngine.js, unchanged;
//! this only does what a browser's WebRTC does: connections, the microphone, the others' voices.
//!
//! Sound: the microphone (devices.rs) → 48 kHz mono → echo cancelled against what the speakers play,
//! noise suppressed, gain set (sonora, WebRTC's own audio processing) → 20 ms Opus packets → every
//! connection whose audio slot holds the microphone. Incoming Opus → decoded (lost packets concealed,
//! from the next packet's FEC when it has one) → the mixer → the speakers.
//!
//! Nothing here knows about Tauri: events go out through `Emit`, so the tests run it as it is.

use super::audio::{self, Arrival, Framer, Level, Mixer, FRAME, PACKET, RATE};
use bytes::Bytes;
use rtc::media::Sample;
use rtc::peer_connection::configuration::media_engine::{MIME_TYPE_OPUS, MIME_TYPE_RTX, MIME_TYPE_VP8};
use rtc::rtp_transceiver::rtp_sender::{RTCPFeedback, RTCRtpCodec, RTCRtpCodecParameters, RTCRtpCodingParameters, RTCRtpEncodingParameters};
use super::video::{self, FrameSink};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::{HashMap, VecDeque};
use std::sync::atomic::{AtomicBool, AtomicU32, AtomicU64, AtomicU8, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use webrtc::media_stream::track_local::static_sample::TrackLocalStaticSample;
use webrtc::media_stream::track_local::TrackLocal;
use webrtc::media_stream::track_remote::{TrackRemote, TrackRemoteEvent};
use webrtc::media_stream::MediaStreamTrack;
use webrtc::peer_connection::{
    register_default_interceptors, MediaEngine, PeerConnection, PeerConnectionBuilder, PeerConnectionEventHandler,
    RTCConfigurationBuilder, RTCIceCandidateInit, RTCIceServer, RTCPeerConnectionIceEvent, RTCPeerConnectionState,
    RTCSdpType, RTCSessionDescription, RTCSignalingState, Registry, SettingEngineBuilder,
};
use rtc::rtp_transceiver::rtp_sender::RtpCodecKind;
use webrtc::rtp_transceiver::{RTCRtpTransceiverDirection, RTCRtpTransceiverInit, RtpSender};

/// Where events for the web side go: `{ pc, type, … }` (Tauri's "vx-rtc" event in the app).
pub type Emit = Arc<dyn Fn(Value) + Send + Sync>;

/// A STUN / TURN server as the host hands it out with `call.join`.
#[derive(Debug, Clone, Deserialize, Default)]
pub struct IceServerIn {
    #[serde(default)]
    pub urls: UrlsIn,
    #[serde(default)]
    pub username: Option<String>,
    #[serde(default)]
    pub credential: Option<String>,
}

/// `urls` may be one address or a list (both are valid in a browser).
#[derive(Debug, Clone, Deserialize)]
#[serde(untagged)]
pub enum UrlsIn { One(String), Many(Vec<String>) }
impl Default for UrlsIn { fn default() -> Self { UrlsIn::Many(vec![]) } }

/// Only stun:, stuns:, turn: and turns: addresses, at most 8 — the list comes from the web side.
pub fn ice_servers(list: &[IceServerIn]) -> Vec<RTCIceServer> {
    list.iter().take(8).filter_map(|s| {
        let urls: Vec<String> = match &s.urls { UrlsIn::One(u) => vec![u.clone()], UrlsIn::Many(v) => v.clone() }
            .into_iter()
            .filter(|u| ["stun:", "stuns:", "turn:", "turns:"].iter().any(|p| u.starts_with(p)) && u.len() < 300)
            .take(8)
            .collect();
        if urls.is_empty() { return None; }
        Some(RTCIceServer { urls, username: s.username.clone().unwrap_or_default(), credential: s.credential.clone().unwrap_or_default(), ..Default::default() })
    }).collect()
}

fn opus_codec() -> RTCRtpCodec {
    RTCRtpCodec { mime_type: MIME_TYPE_OPUS.to_owned(), clock_rate: RATE, channels: 2, sdp_fmtp_line: "minptime=10;useinbandfec=1".to_owned(), rtcp_feedback: vec![] }
}

fn vp8_codec() -> RTCRtpCodec {
    let fb = |typ: &str, parameter: &str| RTCPFeedback { typ: typ.into(), parameter: parameter.into() };
    RTCRtpCodec { mime_type: MIME_TYPE_VP8.to_owned(), clock_rate: 90_000, channels: 0, sdp_fmtp_line: String::new(),
        rtcp_feedback: vec![fb("goog-remb", ""), fb("ccm", "fir"), fb("nack", ""), fb("nack", "pli")] }
}

/// Only what this engine can play: Opus, and VP8 (with its retransmissions) — so a browser or a
/// phone never picks a codec the other side couldn't decode.
fn media_engine() -> Result<MediaEngine, String> {
    let mut m = MediaEngine::default();
    m.register_codec(RTCRtpCodecParameters { rtp_codec: opus_codec(), payload_type: 111 }, RtpCodecKind::Audio).map_err(|e| e.to_string())?;
    m.register_codec(RTCRtpCodecParameters { rtp_codec: vp8_codec(), payload_type: 96 }, RtpCodecKind::Video).map_err(|e| e.to_string())?;
    let rtx = RTCRtpCodec { mime_type: MIME_TYPE_RTX.to_owned(), clock_rate: 90_000, channels: 0, sdp_fmtp_line: "apt=96".into(), rtcp_feedback: vec![] };
    m.register_codec(RTCRtpCodecParameters { rtp_codec: rtx, payload_type: 97 }, RtpCodecKind::Video).map_err(|e| e.to_string())?;
    Ok(m)
}

fn direction_of(s: &str) -> RTCRtpTransceiverDirection {
    match s {
        "sendonly" => RTCRtpTransceiverDirection::Sendonly,
        "recvonly" => RTCRtpTransceiverDirection::Recvonly,
        "inactive" => RTCRtpTransceiverDirection::Inactive,
        _ => RTCRtpTransceiverDirection::Sendrecv,
    }
}

fn direction_str(d: RTCRtpTransceiverDirection) -> &'static str {
    match d {
        RTCRtpTransceiverDirection::Sendonly => "sendonly",
        RTCRtpTransceiverDirection::Recvonly => "recvonly",
        RTCRtpTransceiverDirection::Inactive => "inactive",
        RTCRtpTransceiverDirection::Sendrecv => "sendrecv",
        _ => "stopped",
    }
}

/// One slot this device sends on, with its own track. Audio: the microphone's packets go into it
/// while it HOLDS the microphone and its encoding is ACTIVE (mediaEngine's replaceTrack /
/// setParameters). Video (round 135): the packets of the picture it holds (a camera or a screen).
pub struct Slot {
    pub index: usize,
    pub video: bool,
    track: Arc<TrackLocalStaticSample>,
    sender: Arc<dyn RtpSender>,
    ssrc: u32,
    pt: AtomicU8,
    pub mic: AtomicBool,
    pub active: AtomicBool,
    pub source: Mutex<Option<String>>,
}

impl Slot {
    pub fn sending(&self) -> bool { !self.video && self.mic.load(Ordering::Relaxed) && self.active.load(Ordering::Relaxed) }
    pub fn carries(&self, picture: &str) -> bool {
        self.video && self.active.load(Ordering::Relaxed) && self.source.lock().unwrap().as_deref() == Some(picture)
    }
    async fn refresh_pt(&self) {
        let mime = if self.video { MIME_TYPE_VP8 } else { MIME_TYPE_OPUS };
        if let Ok(p) = self.sender.get_parameters().await {
            if let Some(c) = p.rtp_parameters.codecs.iter().find(|c| c.rtp_codec.mime_type.eq_ignore_ascii_case(mime)) {
                self.pt.store(c.payload_type, Ordering::Relaxed);
            }
        }
    }
}

struct Peer {
    pc: Arc<dyn PeerConnection>,
    slots: Mutex<Vec<Arc<Slot>>>,
    /// Each transceiver's kind: by mid from the descriptions, by index for the ones we add (a
    /// transceiver an offer made shows neither sender nor receiver until media flows).
    kinds: Mutex<(HashMap<String, &'static str>, HashMap<usize, &'static str>)>,
}

/// The kind of each m-line of a description, by its mid.
pub fn sdp_kinds(sdp: &str) -> Vec<(String, &'static str)> {
    let mut out = vec![];
    let mut kind: Option<&'static str> = None;
    for line in sdp.lines() {
        let line = line.trim_end();
        if let Some(m) = line.strip_prefix("m=") {
            kind = if m.starts_with("audio") { Some("audio") } else if m.starts_with("video") { Some("video") } else { None };
        } else if let (Some(mid), Some(k)) = (line.strip_prefix("a=mid:"), kind) {
            out.push((mid.to_string(), k));
        }
    }
    out
}

/// A transceiver as the web side mirrors it.
#[derive(Debug, Serialize, Clone)]
pub struct TxInfo { pub index: usize, pub mid: Option<String>, pub kind: &'static str, pub direction: &'static str }

#[derive(Debug, Serialize)]
pub struct Described { #[serde(rename = "type")] pub kind: String, pub sdp: String, pub signaling: String, pub transceivers: Vec<TxInfo> }

/// The microphone side: level (for "speaking"), and whether it is open at all.
#[derive(Default)]
pub struct MicState { level: AtomicU32, pub open: AtomicBool, pub sent: AtomicU64 }
impl MicState {
    pub fn level(&self) -> f32 { f32::from_bits(self.level.load(Ordering::Relaxed)) }
    fn set_level(&self, v: f32) { self.level.store(v.to_bits(), Ordering::Relaxed); }
}

pub struct Engine {
    emit: Emit,
    peers: Mutex<HashMap<String, Arc<Peer>>>,
    pub mixer: Arc<Mutex<Mixer>>,
    /// What the speakers played, for the echo canceller (devices.rs pushes, the mic pipeline takes).
    pub far_end: Arc<Mutex<VecDeque<f32>>>,
    pub mic: Arc<MicState>,
    packets: tokio::sync::mpsc::UnboundedSender<Bytes>,
    remote_n: AtomicU64,
    /// Remote tracks by key → whether they are heard / shown (the web side's track.enabled).
    remote_on: Mutex<HashMap<String, bool>>,
    video_packets: tokio::sync::mpsc::UnboundedSender<(String, Bytes, Duration)>,
    /// Pictures whose next frame must be a keyframe (a connection just started carrying them).
    keyframes: Mutex<std::collections::HashSet<String>>,
    video_sink: Mutex<Option<FrameSink>>,
    /// How big each picture is shown (round 137): the JPEGs are made that size.
    views: Mutex<HashMap<String, (u32, u32)>>,
    /// Keyframe requests (PLI / FIR) viewers sent for our pictures.
    pub keyframe_requests: AtomicU64,
    /// Itself, for tasks started from `&self` methods.
    this: std::sync::OnceLock<std::sync::Weak<Engine>>,
    /// Pictures ended by their device (the web side ends their track).
    pub captures: video::Captures,
    /// Who else listens to the cleaned microphone (voice messages, dictation — round 134).
    taps: Mutex<Vec<Tap>>,
}

/// A listener on the microphone after echo cancelling and noise suppression, at its own rate.
pub struct Tap { pub id: u64, rate: audio::Resampler, pending: Vec<f32>, chunk: usize, send: Box<dyn FnMut(Vec<f32>) + Send> }

impl Tap {
    /// `send` gets `chunk` samples at a time at `rate` Hz.
    pub fn new(id: u64, rate: u32, chunk: usize, send: Box<dyn FnMut(Vec<f32>) + Send>) -> Self {
        Self { id, rate: audio::Resampler::new(RATE, rate.clamp(8_000, RATE)), pending: vec![], chunk: chunk.clamp(80, 48_000), send }
    }
    fn feed(&mut self, clean48: &[f32]) {
        self.rate.process(clean48, &mut self.pending);
        while self.pending.len() >= self.chunk {
            let rest = self.pending.split_off(self.chunk);
            (self.send)(std::mem::replace(&mut self.pending, rest));
        }
    }
}

impl Engine {
    /// Inside a Tokio runtime (Tauri's): the packet fan-out runs as a task of it.
    pub fn new(emit: Emit) -> Arc<Self> {
        let (tx, mut rx) = tokio::sync::mpsc::unbounded_channel::<Bytes>();
        let (vtx, mut vrx) = tokio::sync::mpsc::unbounded_channel::<(String, Bytes, Duration)>();
        let me = Arc::new(Self {
            emit,
            peers: Mutex::new(HashMap::new()),
            mixer: Arc::new(Mutex::new(Mixer::default())),
            far_end: Arc::new(Mutex::new(VecDeque::new())),
            mic: Arc::new(MicState::default()),
            packets: tx,
            remote_n: AtomicU64::new(0),
            remote_on: Mutex::new(HashMap::new()),
            taps: Mutex::new(vec![]),
            video_packets: vtx,
            keyframes: Mutex::new(Default::default()),
            video_sink: Mutex::new(None),
            views: Mutex::new(HashMap::new()),
            keyframe_requests: AtomicU64::new(0),
            this: std::sync::OnceLock::new(),
            captures: video::Captures::default(),
        });
        let _ = me.this.set(Arc::downgrade(&me));
        let weak_v = Arc::downgrade(&me);
        tokio::spawn(async move {
            let mut clocks: HashMap<String, Instant> = HashMap::new();
            while let Some((picture, data, dur)) = vrx.recv().await {
                let Some(me) = weak_v.upgrade() else { break };
                let slots: Vec<Arc<Slot>> = me.peers.lock().unwrap().values()
                    .flat_map(|p| p.slots.lock().unwrap().clone()).filter(|s| s.carries(&picture)).collect();
                if slots.is_empty() { continue; }
                let now = Instant::now();
                let ts = clocks.entry(picture.clone()).or_insert(now);
                *ts = if now.duration_since(*ts) > Duration::from_millis(500) { now } else { (*ts + dur).max(now - Duration::from_millis(100)) };
                for s in slots {
                    let pt = s.pt.load(Ordering::Relaxed);
                    if pt == 0 { continue; }
                    let sample = Sample { data: data.clone(), duration: dur, ..Sample::new(*ts) };
                    let _ = s.track.sample_writer(s.ssrc, pt).write_sample(&sample).await;
                }
            }
        });
        let weak = Arc::downgrade(&me);
        tokio::spawn(async move {
            let mut ts = Instant::now();
            while let Some(pkt) = rx.recv().await {
                let Some(me) = weak.upgrade() else { break };
                let slots: Vec<Arc<Slot>> = me.peers.lock().unwrap().values()
                    .flat_map(|p| p.slots.lock().unwrap().clone()).filter(|s| s.sending()).collect();
                if slots.is_empty() { continue; }
                // Samples are timed by their count, not the clock: 20 ms each.
                let now = Instant::now();
                ts = if now.duration_since(ts) > Duration::from_millis(200) { now } else { ts + Duration::from_millis(20) };
                for s in slots {
                    let pt = s.pt.load(Ordering::Relaxed);
                    if pt == 0 { continue; }   // not negotiated yet
                    let sample = Sample { data: pkt.clone(), duration: Duration::from_millis(20), ..Sample::new(ts) };
                    if s.track.sample_writer(s.ssrc, pt).write_sample(&sample).await.is_ok() {
                        me.mic.sent.fetch_add(1, Ordering::Relaxed);
                    }
                }
            }
        });
        me
    }

    fn peer(&self, id: &str) -> Result<Arc<Peer>, String> {
        self.peers.lock().unwrap().get(id).cloned().ok_or_else(|| "no such connection".to_string())
    }
    pub fn peer_count(&self) -> usize { self.peers.lock().unwrap().len() }

    /// An Opus packet of the microphone (the pipeline thread) → every slot that holds the microphone.
    pub fn send_packet(&self, pkt: Bytes) { let _ = self.packets.send(pkt); }
    pub fn set_level(&self, v: f32) { self.mic.set_level(v); }
    // ── video (round 135) ──
    pub fn send_video(&self, picture: &str, data: Bytes, dur: Duration) { let _ = self.video_packets.send((picture.to_string(), data, dur)); }
    /// Is any connection carrying this picture (else it isn't encoded at all)?
    pub fn video_wanted(&self, picture: &str) -> bool {
        self.peers.lock().unwrap().values().any(|p| p.slots.lock().unwrap().iter().any(|s| s.carries(picture)))
    }
    pub fn request_keyframe(&self, picture: &str) { self.keyframes.lock().unwrap().insert(picture.to_string()); }
    pub fn take_keyframe(&self, picture: &str) -> bool { self.keyframes.lock().unwrap().remove(picture) }
    pub fn set_video_sink(&self, sink: Option<FrameSink>) { *self.video_sink.lock().unwrap() = sink; }
    /// The size a picture is shown at now (the biggest of its views; 0 × 0 → no view).
    pub fn set_view(&self, picture: &str, w: u32, h: u32) {
        let mut v = self.views.lock().unwrap();
        if w == 0 || h == 0 { v.remove(picture); } else if v.len() < 256 || v.contains_key(picture) { v.insert(picture.to_string(), (w.min(4096), h.min(4096))); }
    }
    pub fn view_of(&self, picture: &str) -> Option<(u32, u32)> { self.views.lock().unwrap().get(picture).copied() }
    /// A viewer asked for a keyframe (it lost one, or just started): every picture this connection
    /// carries starts again from one at once — no frozen, smeared picture until the next timed one.
    pub(crate) fn keyframe_asked(&self, pc: &str) {
        let carried: Vec<String> = self.peers.lock().unwrap().get(pc).map(|p| p.slots.lock().unwrap().iter()
            .filter(|s| s.video).filter_map(|s| s.source.lock().unwrap().clone()).collect()).unwrap_or_default();
        if carried.is_empty() { return; }
        self.keyframe_requests.fetch_add(1, Ordering::Relaxed);
        for c in carried { self.request_keyframe(&c); }
    }
    pub fn has_video_sink(&self) -> bool { self.video_sink.lock().unwrap().is_some() }
    pub fn show_frame(&self, picture: &str, jpeg: &[u8]) {
        let sink = self.video_sink.lock().unwrap().clone();
        if let Some(s) = sink { s(picture, jpeg); }
    }
    /// A camera or screen ended by itself (unplugged, the portal's stop button).
    pub fn video_ended(&self, picture: &str) {
        (self.emit)(json!({ "type": "localended", "track": picture }));
    }
    fn remote_shown(&self, key: &str) -> bool { self.remote_on.lock().unwrap().get(key).copied().unwrap_or(true) }

    pub fn add_tap(&self, tap: Tap) { self.taps.lock().unwrap().push(tap); }
    pub fn remove_tap(&self, id: u64) -> bool { let mut t = self.taps.lock().unwrap(); let n = t.len(); t.retain(|x| x.id != id); t.len() != n }
    pub fn tap_count(&self) -> usize { self.taps.lock().unwrap().len() }
    fn feed_taps(&self, clean: &[f32]) {
        let mut taps = self.taps.lock().unwrap();
        for t in taps.iter_mut() { t.feed(clean); }
    }

    pub async fn create(self: &Arc<Self>, id: &str, servers: &[IceServerIn]) -> Result<(), String> {
        if id.is_empty() || id.len() > 64 { return Err("bad id".into()); }
        if self.peers.lock().unwrap().contains_key(id) { return Ok(()); }
        if self.peer_count() >= 16 { return Err("too many connections".into()); }
        let mut media = media_engine()?;
        let registry = register_default_interceptors(Registry::new(), &mut media).map_err(|e| e.to_string())?
            // Round 137: viewers' keyframe requests reach us (the last stage marks them for the app).
            .with(rtc::interceptor::Slot::from(14_000), KeyframeRequests::default());
        let config = RTCConfigurationBuilder::new().with_ice_servers(ice_servers(servers)).build();
        // Browsers hide their addresses behind name.local candidates: those are looked up.
        let settings = SettingEngineBuilder::default()
            .with_multicast_dns_mode(rtc::ice::mdns::MulticastDnsMode::QueryOnly)
            .with_multicast_dns_timeout(Some(Duration::from_secs(5)))
            .build();
        let handler = Arc::new(Events { id: id.to_string(), engine: Arc::downgrade(self) });
        let pc = PeerConnectionBuilder::new()
            .with_configuration(config)
            .with_media_engine(media)
            .with_interceptor_registry(registry)
            .with_setting_engine(settings)
            .with_handler(handler)
            .with_udp_addrs(vec!["0.0.0.0:0"])
            .build()
            .await
            .map_err(|e| e.to_string())?;
        self.peers.lock().unwrap().insert(id.to_string(), Arc::new(Peer { pc: Arc::new(pc), slots: Mutex::new(vec![]), kinds: Mutex::new(Default::default()) }));
        Ok(())
    }

    fn new_track(video: bool) -> Result<(Arc<TrackLocalStaticSample>, u32), String> {
        let ssrc = rand::random::<u32>();
        let sid = format!("vx-{:08x}", rand::random::<u32>());
        let (kind, codec, label) = if video { (RtpCodecKind::Video, vp8_codec(), "camera") } else { (RtpCodecKind::Audio, opus_codec(), "microphone") };
        let track = MediaStreamTrack::new(sid.clone(), format!("{sid}-{}", if video { "v" } else { "a" }), label.into(), kind,
            vec![RTCRtpEncodingParameters { rtp_coding_parameters: RTCRtpCodingParameters { ssrc: Some(ssrc), ..Default::default() }, codec, ..Default::default() }]);
        Ok((Arc::new(TrackLocalStaticSample::new(Instant::now(), track).map_err(|e| e.to_string())?), ssrc))
    }

    fn slot(&self, pc: &str, index: usize, video: bool, track: Arc<TrackLocalStaticSample>, sender: Arc<dyn RtpSender>, ssrc: u32, mic: bool, active: bool) -> Arc<Slot> {
        if video {
            // Keyframe requests about what we send may arrive on our own track too.
            // Its events exist only once the track is bound (after negotiation): until then poll()
            // answers None at once, so it is asked again — until the track or the engine is gone.
            let (weak, pc, t) = (self.this.get().cloned().unwrap_or_default(), pc.to_string(), Arc::downgrade(&track));
            tokio::spawn(async move {
                use webrtc::media_stream::track_local::TrackLocalEvent;
                loop {
                    let Some(track) = t.upgrade() else { break };
                    match track.poll().await {
                        Some(TrackLocalEvent::OnRtcpPacket(p)) => {
                            let Some(me) = weak.upgrade() else { break };
                            if p.iter().any(is_keyframe_request) { me.keyframe_asked(&pc); }
                        }
                        None => { drop(track); if weak.strong_count() == 0 { break; } tokio::time::sleep(Duration::from_millis(500)).await; }
                        Some(_) => {}
                    }
                }
            });
        }
        Arc::new(Slot { index, video, track, sender, ssrc, pt: AtomicU8::new(0), mic: AtomicBool::new(mic), active: AtomicBool::new(active), source: Mutex::new(None) })
    }

    /// addTransceiver: a slot of ours of that kind (sendrecv, so a camera can go in later without
    /// renegotiating — mediaEngine's rule).
    pub async fn add_transceiver(&self, id: &str, kind: &str, direction: &str, mic: bool, active: bool) -> Result<Vec<TxInfo>, String> {
        let p = self.peer(id)?;
        let video = kind == "video";
        let (track, ssrc) = Self::new_track(video)?;
        let dir = match direction_of(direction) { RTCRtpTransceiverDirection::Recvonly | RTCRtpTransceiverDirection::Inactive => RTCRtpTransceiverDirection::Sendrecv, d => d };
        let tx = p.pc.add_transceiver_from_track(track.clone() as Arc<dyn TrackLocal>, Some(RTCRtpTransceiverInit { direction: dir, streams: vec![], send_encodings: vec![] }))
            .await.map_err(|e| e.to_string())?;
        let sender = tx.sender().await.map_err(|e| e.to_string())?.ok_or("no sender")?;
        let index = p.pc.get_transceivers().await.len().saturating_sub(1);
        p.kinds.lock().unwrap().1.insert(index, if video { "video" } else { "audio" });
        p.slots.lock().unwrap().push(self.slot(id, index, video, track, sender, ssrc, mic && !video, active));
        Ok(self.transceivers(&p).await)
    }

    /// The slot (transceiver index) a remote track came in on, if it can be found.
    async fn slot_of(&self, id: &str, track: &Arc<dyn TrackRemote>) -> Option<usize> {
        let p = self.peer(id).ok()?;
        let want = track.track_id().await;
        for (index, t) in p.pc.get_transceivers().await.into_iter().enumerate() {
            let Some(r) = t.receiver().await.ok().flatten() else { continue };
            if Arc::ptr_eq(r.track(), track) || r.track().track_id().await == want { return Some(index); }
        }
        None
    }

    async fn transceivers(&self, p: &Peer) -> Vec<TxInfo> {
        let mut out = vec![];
        for (index, t) in p.pc.get_transceivers().await.into_iter().enumerate() {
            let kind = self.kind_of(p, index, &*t).await;
            let direction = t.direction().await.map(direction_str).unwrap_or("stopped");
            out.push(TxInfo { index, mid: t.mid().await.ok().flatten(), kind, direction });
        }
        out
    }

    async fn kind_of(&self, p: &Peer, index: usize, t: &dyn webrtc::rtp_transceiver::RtpTransceiver) -> &'static str {
        let mid = t.mid().await.ok().flatten();
        {
            let k = p.kinds.lock().unwrap();
            if let Some(kind) = mid.as_ref().and_then(|m| k.0.get(m)) { return kind; }
            if let Some(kind) = k.1.get(&index) { return kind; }
        }
        if let Some(r) = t.receiver().await.ok().flatten() { if r.track().kind().await == RtpCodecKind::Video { return "video"; } }
        if let Some(s) = t.sender().await.ok().flatten() { if s.track().kind().await == RtpCodecKind::Video { return "video"; } }
        "audio"
    }

    fn learn(&self, p: &Peer, sdp: &str) {
        let mut k = p.kinds.lock().unwrap();
        for (mid, kind) in sdp_kinds(sdp) { k.0.insert(mid, kind); }
    }

    /// The answering side: every slot the offer brought gets a track of ours, so it can send
    /// (mediaEngine's bindSlots then puts the microphone — or a camera — in it). JSEP: add_track takes the
    /// offered transceiver of its kind that has no sender yet.
    async fn bind_offered_slots(&self, pid: &str, p: &Peer) -> Result<(), String> {
        let txs = p.pc.get_transceivers().await;
        for (index, t) in txs.iter().enumerate() {
            if t.sender().await.ok().flatten().is_some() { continue; }
            let video = self.kind_of(p, index, &**t).await == "video";
            let (track, ssrc) = Self::new_track(video)?;
            let sender = p.pc.add_track(track.clone() as Arc<dyn TrackLocal>).await.map_err(|e| e.to_string())?;
            p.slots.lock().unwrap().push(self.slot(&pid, index, video, track, sender, ssrc, false, false));
        }
        Ok(())
    }

    async fn refresh(&self, p: &Peer) {
        let slots = p.slots.lock().unwrap().clone();
        for s in slots { s.refresh_pt().await; }
    }

    async fn signaling(&self, p: &Peer) -> String {
        match (p.pc.pending_local_description().await, p.pc.pending_remote_description().await) {
            (Some(_), _) => "have-local-offer".into(),
            (_, Some(_)) => "have-remote-offer".into(),
            _ => "stable".into(),
        }
    }

    /// setLocalDescription() without an argument: an answer to a pending offer, else an offer.
    pub async fn set_local(&self, id: &str) -> Result<Described, String> {
        let p = self.peer(id)?;
        let answering = matches!(p.pc.pending_remote_description().await, Some(d) if d.sdp_type == RTCSdpType::Offer);
        let desc = if answering { p.pc.create_answer(None).await } else { p.pc.create_offer(None).await }.map_err(|e| e.to_string())?;
        p.pc.set_local_description(desc.clone()).await.map_err(|e| e.to_string())?;
        self.refresh(&p).await;
        let sdp = p.pc.local_description().await.map(|d| d.sdp).unwrap_or(desc.sdp);
        self.learn(&p, &sdp);
        Ok(Described { kind: if answering { "answer" } else { "offer" }.into(), sdp, signaling: self.signaling(&p).await, transceivers: self.transceivers(&p).await })
    }

    pub async fn set_remote(&self, id: &str, kind: &str, sdp: String) -> Result<Described, String> {
        let p = self.peer(id)?;
        if sdp.len() > 64 * 1024 { return Err("description too long".into()); }
        let desc = match kind {
            "offer" => RTCSessionDescription::offer(sdp),
            "answer" => RTCSessionDescription::answer(sdp),
            "pranswer" => RTCSessionDescription::pranswer(sdp),
            _ => return Err("unknown description".into()),
        }.map_err(|e| e.to_string())?;
        // An offer while ours is out (the polite side of a clash): ours is rolled back first,
        // as a browser does by itself.
        if desc.sdp_type == RTCSdpType::Offer && p.pc.pending_local_description().await.is_some() {
            let rollback: RTCSessionDescription = serde_json::from_value(json!({ "type": "rollback", "sdp": "" })).map_err(|e| e.to_string())?;
            p.pc.set_local_description(rollback).await.map_err(|e| e.to_string())?;
        }
        let offer = desc.sdp_type == RTCSdpType::Offer;
        self.learn(&p, &desc.sdp);
        p.pc.set_remote_description(desc).await.map_err(|e| e.to_string())?;
        if offer { self.bind_offered_slots(id, &p).await?; }
        self.refresh(&p).await;
        Ok(Described { kind: kind.into(), sdp: String::new(), signaling: self.signaling(&p).await, transceivers: self.transceivers(&p).await })
    }

    pub async fn add_ice(&self, id: &str, candidate: RTCIceCandidateInit) -> Result<(), String> {
        let p = self.peer(id)?;
        if candidate.candidate.is_empty() { return Ok(()); }   // end of candidates
        p.pc.add_ice_candidate(candidate).await.map_err(|e| e.to_string())
    }

    /// replaceTrack(mic | picture | null) and setParameters({ active }) on a slot. A video slot that
    /// starts carrying a picture gets a keyframe at once (the other side can't start without one).
    pub fn set_sender(&self, id: &str, index: usize, mic: Option<bool>, active: Option<bool>, source: Option<Option<String>>) -> Result<(), String> {
        let p = self.peer(id)?;
        let slots = p.slots.lock().unwrap();
        let s = slots.iter().find(|s| s.index == index).ok_or("not a slot of ours")?;
        if let Some(m) = mic { if !s.video { s.mic.store(m, Ordering::Relaxed); } }
        if let Some(a) = active {
            if a && !s.active.swap(a, Ordering::Relaxed) { if let Some(src) = s.source.lock().unwrap().clone() { self.request_keyframe(&src); } }
            s.active.store(a, Ordering::Relaxed);
        }
        if let (Some(src), true) = (source, s.video) {
            let mut cur = s.source.lock().unwrap();
            if *cur != src { if let Some(new) = &src { self.request_keyframe(new); } }
            *cur = src.filter(|x| !x.is_empty() && x.len() <= 64);
        }
        Ok(())
    }

    pub async fn set_direction(&self, id: &str, index: usize, direction: &str) -> Result<Vec<TxInfo>, String> {
        let p = self.peer(id)?;
        let txs = p.pc.get_transceivers().await;
        let t = txs.get(index).ok_or("no such transceiver")?;
        let has_sender = t.sender().await.ok().flatten().is_some();
        // A slot with nothing to send (video, this version) only receives.
        let d = match direction_of(direction) { RTCRtpTransceiverDirection::Sendrecv if !has_sender => RTCRtpTransceiverDirection::Recvonly, d => d };
        t.set_direction(d).await.map_err(|e| e.to_string())?;
        Ok(self.transceivers(&p).await)
    }

    pub async fn restart_ice(&self, id: &str) -> Result<(), String> { self.peer(id)?.pc.restart_ice().await.map_err(|e| e.to_string()) }

    pub async fn close(&self, id: &str) {
        let p = self.peers.lock().unwrap().remove(id);
        if let Some(p) = p { let _ = p.pc.close().await; }
        let prefix = format!("{id}/");
        self.mixer.lock().unwrap().remove_prefix(&prefix);
        self.remote_on.lock().unwrap().retain(|k, _| !k.starts_with(&prefix));
    }

    pub async fn close_all(&self) {
        let ids: Vec<String> = self.peers.lock().unwrap().keys().cloned().collect();
        for id in ids { self.close(&id).await; }
    }

    /// A remote track heard or not (the web side's track.enabled — "shown muted, not heard").
    pub fn set_remote_enabled(&self, key: &str, on: bool) {
        // (video keys are only in remote_on: a hidden picture is not decoded into JPEGs)
        self.remote_on.lock().unwrap().insert(key.to_string(), on);
        self.mixer.lock().unwrap().set_enabled(key, on);
    }

    /// Someone's camera or screen: depacketised, decoded, shown (when the call shows it), and a
    /// keyframe asked for whenever one is needed — at the start, and after a loss it can't hide.
    fn on_remote_video(self: &Arc<Self>, id: &str, track: Arc<dyn TrackRemote>, index: Option<usize>) {
        let key = format!("{id}/{}", self.remote_n.fetch_add(1, Ordering::Relaxed));
        (self.emit)(json!({ "pc": id, "type": "track", "track": key, "kind": "video", "index": index }));
        let weak = Arc::downgrade(self);
        let id = id.to_string();
        tokio::spawn(async move {
            use rtc::media::io::sample_builder::SampleBuilder;
            use rtc::rtp::codec::vp8::Vp8Packet;
            let mut builder = SampleBuilder::new(256, Vp8Packet::default(), 90_000).with_max_time_delay(Duration::from_millis(400));
            let mut last_pli: Option<Instant> = None;
            let ask = |last: &mut Option<Instant>, track: &Arc<dyn TrackRemote>| {
                let due = last.is_none_or(|t| t.elapsed() >= Duration::from_millis(800));
                if due { *last = Some(Instant::now()); }
                let track = track.clone();
                async move {
                    if !due { return; }
                    let media_ssrc = track.ssrcs().await.first().copied().unwrap_or(0);
                    let pli = rtc::rtcp::payload_feedbacks::picture_loss_indication::PictureLossIndication { sender_ssrc: 0, media_ssrc };
                    let _ = track.write_rtcp(vec![Box::new(pli)]).await;
                }
            };
            // Round 139: decoding and JPEGs on their own thread (video::DecodeWorker), not on this runtime.
            let (want_key, mut wanted) = tokio::sync::mpsc::unbounded_channel::<()>();
            let (w1, w2, k1, k2) = (weak.clone(), weak.clone(), key.clone(), key.clone());
            let worker = video::DecodeWorker::start(
                move || w1.upgrade().map(|me| (me.has_video_sink() && me.remote_shown(&k1), video::view_box(me.view_of(&k1)))).unwrap_or((false, (0, 0))),
                move |d| match d {
                    video::Decoded::Show(jpg) => { if let Some(me) = w2.upgrade() { me.show_frame(&k2, &jpg); } }
                    video::Decoded::WantKey => { let _ = want_key.send(()); }
                },
            );
            ask(&mut last_pli, &track).await;   // start from a keyframe
            loop {
                tokio::select! {
                    ev = track.poll() => {
                        let Some(ev) = ev else { break };
                        match ev {
                            TrackRemoteEvent::OnRtcpPacket(p) => { if let Some(me) = weak.upgrade() { if p.iter().any(is_keyframe_request) { me.keyframe_asked(&id); } } }
                            TrackRemoteEvent::OnRtpPacket(pkt) => {
                                if weak.upgrade().is_none() { break; }
                                builder.push(Instant::now(), pkt);
                                while let Some(sample) = builder.pop(Instant::now()) {
                                    if !worker.push(sample.data.to_vec()) { ask(&mut last_pli, &track).await; }
                                }
                            }
                            TrackRemoteEvent::OnEnded => break,
                            _ => {}
                        }
                    }
                    Some(()) = wanted.recv() => ask(&mut last_pli, &track).await,
                }
            }
            drop(worker);
            if let Some(me) = weak.upgrade() { (me.emit)(json!({ "pc": id, "type": "trackended", "track": key })); }
        });
    }

    fn on_remote_audio(self: &Arc<Self>, id: &str, track: Arc<dyn TrackRemote>, index: Option<usize>) {
        let key = format!("{id}/{}", self.remote_n.fetch_add(1, Ordering::Relaxed));
        {
            let mut m = self.mixer.lock().unwrap();
            m.add(&key);
            if let Some(on) = self.remote_on.lock().unwrap().get(&key) { m.set_enabled(&key, *on); }
        }
        (self.emit)(json!({ "pc": id, "type": "track", "track": key, "kind": "audio", "index": index }));
        let weak = Arc::downgrade(self);
        let id = id.to_string();
        tokio::spawn(async move {
            let Ok(mut dec) = opus::Decoder::new(RATE, opus::Channels::Mono) else { return };
            let mut expected: Option<u16> = None;
            let mut pcm = vec![0f32; 5760];
            while let Some(ev) = track.poll().await {
                let TrackRemoteEvent::OnRtpPacket(pkt) = ev else {
                    if matches!(ev, TrackRemoteEvent::OnEnded) { break; }
                    if let TrackRemoteEvent::OnRtcpPacket(p) = &ev { if let Some(me) = weak.upgrade() { if p.iter().any(is_keyframe_request) { me.keyframe_asked(&id); } } }
                    continue;
                };
                let Some(me) = weak.upgrade() else { break };
                let seq = pkt.header.sequence_number;
                let data = &pkt.payload;
                let mut out: Vec<f32> = Vec::with_capacity(PACKET * 2);
                match audio::arrival(expected, seq) {
                    Arrival::Late => continue,
                    Arrival::AfterLoss(n) => {
                        for k in 0..n {
                            // The last lost one comes back from this packet's FEC; the others are concealed.
                            let got = if k + 1 == n { dec.decode_float(data, &mut pcm[..PACKET], true) } else { dec.decode_float(&[], &mut pcm[..PACKET], false) };
                            if let Ok(len) = got { out.extend_from_slice(&pcm[..len]); }
                        }
                    }
                    Arrival::InOrder | Arrival::Restart => {}
                }
                if let Ok(len) = dec.decode_float(data, &mut pcm, false) { out.extend_from_slice(&pcm[..len]); }
                expected = Some(seq.wrapping_add(1));
                me.mixer.lock().unwrap().push(&key, &out);
            }
            if let Some(me) = weak.upgrade() {
                me.mixer.lock().unwrap().remove(&key);
                (me.emit)(json!({ "pc": id, "type": "trackended", "track": key }));
            }
        });
    }
}

/// A keyframe request (PLI or FIR)?
fn is_keyframe_request(p: &Box<dyn rtc::rtcp::Packet>) -> bool {
    let a = p.as_any();
    a.is::<rtc::rtcp::payload_feedbacks::picture_loss_indication::PictureLossIndication>() || a.is::<rtc::rtcp::payload_feedbacks::full_intra_request::FullIntraRequest>()
}

/// The last interceptor (round 137, webrtc-rs's own pattern): inbound RTCP stops at the end of the
/// chain unless marked for the application — keyframe requests are, everything else (reports,
/// NACKs, bandwidth feedback) stays with the interceptors that act on it.
#[derive(Default)]
pub(crate) struct KeyframeRequests { read: VecDeque<rtc::interceptor::TaggedPacket>, write: VecDeque<rtc::interceptor::TaggedPacket> }

impl rtc::sansio::Protocol<rtc::interceptor::TaggedPacket, rtc::interceptor::TaggedPacket, ()> for KeyframeRequests {
    type Rout = rtc::interceptor::TaggedPacket;
    type Wout = rtc::interceptor::TaggedPacket;
    type Eout = ();
    type Error = rtc::shared::error::Error;
    type Time = Instant;
    fn handle_read(&mut self, mut msg: rtc::interceptor::TaggedPacket) -> Result<(), Self::Error> {
        if let rtc::interceptor::Packet::Rtcp(packets) = &msg.message.packet {
            let asks: Vec<Box<dyn rtc::rtcp::Packet>> = packets.iter().filter(|p| is_keyframe_request(p)).cloned().collect();
            if asks.is_empty() { return Ok(()); }
            msg.message.packet = rtc::interceptor::Packet::Rtcp(asks);
            msg.message.add(rtc::interceptor::Attribute::DeliverToApplication);
        }
        self.read.push_back(msg);
        Ok(())
    }
    fn poll_read(&mut self) -> Option<Self::Rout> { self.read.pop_front() }
    fn handle_write(&mut self, msg: rtc::interceptor::TaggedPacket) -> Result<(), Self::Error> { self.write.push_back(msg); Ok(()) }
    fn poll_write(&mut self) -> Option<Self::Wout> { self.write.pop_front() }
}

impl rtc::interceptor::Interceptor for KeyframeRequests {
    fn bind_local_stream(&mut self, _: &rtc::interceptor::StreamInfo) {}
    fn unbind_local_stream(&mut self, _: &rtc::interceptor::StreamInfo) {}
    fn bind_remote_stream(&mut self, _: &rtc::interceptor::StreamInfo) {}
    fn unbind_remote_stream(&mut self, _: &rtc::interceptor::StreamInfo) {}
}

/// The connection's events → the web side.
struct Events { id: String, engine: std::sync::Weak<Engine> }

#[async_trait::async_trait]
impl PeerConnectionEventHandler for Events {
    async fn on_negotiation_needed(&self) {
        if let Some(e) = self.engine.upgrade() { (e.emit)(json!({ "pc": self.id, "type": "negotiationneeded" })); }
    }
    async fn on_ice_candidate(&self, event: RTCPeerConnectionIceEvent) {
        let Some(e) = self.engine.upgrade() else { return };
        if let Ok(c) = event.candidate.to_json() {
            (e.emit)(json!({ "pc": self.id, "type": "icecandidate", "candidate": c.candidate, "sdpMLineIndex": c.sdp_mline_index.unwrap_or(0) }));
        }
    }
    async fn on_signaling_state_change(&self, state: RTCSignalingState) {
        if let Some(e) = self.engine.upgrade() { (e.emit)(json!({ "pc": self.id, "type": "signalingstate", "state": state.to_string() })); }
    }
    async fn on_connection_state_change(&self, state: RTCPeerConnectionState) {
        if let Some(e) = self.engine.upgrade() { (e.emit)(json!({ "pc": self.id, "type": "connectionstate", "state": state.to_string() })); }
    }
    async fn on_track(&self, track: Arc<dyn TrackRemote>) {
        let Some(e) = self.engine.upgrade() else { return };
        // Round 139: which slot it came in on — with a camera AND a screen, the web side must tell them apart
        // (the first track to arrive is not always the camera's).
        let index = e.slot_of(&self.id, &track).await;
        if track.kind().await == RtpCodecKind::Audio { e.on_remote_audio(&self.id, track, index); } else { e.on_remote_video(&self.id, track, index); }
    }
}

/// THE MICROPHONE'S PROCESSING: 48 kHz mono in → 20 ms Opus packets out, echo cancelled against the
/// speakers, noise suppressed, gain set. One per open microphone; runs on its own thread.
pub struct MicPipeline {
    apm: sonora::AudioProcessing,
    enc: opus::Encoder,
    capture: Framer,
    render: Framer,
    packet: Vec<f32>,
    level: Level,
    out: Vec<u8>,
}

impl MicPipeline {
    pub fn new() -> Result<Self, String> {
        use sonora::config::{EchoCanceller, GainController2, NoiseSuppression};
        let config = sonora::Config {
            echo_canceller: Some(EchoCanceller::default()),
            noise_suppression: Some(NoiseSuppression::default()),
            gain_controller2: Some(GainController2::default()),
            ..Default::default()
        };
        let apm = sonora::AudioProcessing::builder()
            .config(config)
            .capture_config(sonora::StreamConfig::new(RATE, 1))
            .render_config(sonora::StreamConfig::new(RATE, 1))
            .build();
        let mut enc = opus::Encoder::new(RATE, opus::Channels::Mono, opus::Application::Voip).map_err(|e| e.to_string())?;
        let _ = enc.set_bitrate(opus::Bitrate::Bits(32_000));
        let _ = enc.set_inband_fec(true);
        let _ = enc.set_packet_loss_perc(10);
        Ok(Self { apm, enc, capture: Framer::default(), render: Framer::default(), packet: Vec::with_capacity(PACKET), level: Level::default(), out: vec![0u8; 1500] })
    }

    /// What the speakers played since the last call (the echo to take out).
    pub fn far_end(&mut self, played: &[f32]) {
        self.render.push(played);
        let mut sink = [0f32; FRAME];
        while let Some(f) = self.render.next(FRAME) {
            let _ = self.apm.process_render_f32(&[&f], &mut [&mut sink]);
        }
    }

    /// Captured samples → the packets they complete, and the level now.
    pub fn capture(&mut self, pcm: &[f32]) -> (Vec<Bytes>, f32) {
        let (p, l, _) = self.capture_clean(pcm);
        (p, l)
    }

    /// The same, with the cleaned samples (for voice messages and dictation).
    pub fn capture_clean(&mut self, pcm: &[f32]) -> (Vec<Bytes>, f32, Vec<f32>) {
        self.capture.push(pcm);
        let mut packets = vec![];
        let mut all = Vec::with_capacity(pcm.len() + FRAME);
        let mut clean = [0f32; FRAME];
        while let Some(f) = self.capture.next(FRAME) {
            if self.apm.process_capture_f32(&[&f], &mut [&mut clean]).is_err() { clean.copy_from_slice(&f); }
            all.extend_from_slice(&clean);
            self.level.update(&clean);
            self.packet.extend_from_slice(&clean);
            if self.packet.len() >= PACKET {
                if let Ok(n) = self.enc.encode_float(&self.packet[..PACKET], &mut self.out) { packets.push(Bytes::copy_from_slice(&self.out[..n])); }
                self.packet.clear();
            }
        }
        (packets, self.level.get(), all)
    }
}

/// Runs a microphone: samples come in on `rx` (devices.rs, or a test), packets go to the engine.
/// Ends when the sender is dropped (the microphone closed).
pub fn run_mic(engine: Arc<Engine>, rx: std::sync::mpsc::Receiver<Vec<f32>>) {
    let mut pipe = match MicPipeline::new() { Ok(p) => p, Err(e) => { eprintln!("vexyline: microphone processing: {e}"); return; } };
    engine.mic.open.store(true, Ordering::Relaxed);
    while let Ok(pcm) = rx.recv() {
        let played: Vec<f32> = { let mut q = engine.far_end.lock().unwrap(); q.drain(..).collect() };
        if !played.is_empty() { pipe.far_end(&played); }
        let (packets, level, clean) = pipe.capture_clean(&pcm);
        engine.set_level(level);
        if !clean.is_empty() { engine.feed_taps(&clean); }
        // Packets only when a call has a connection (a voice message alone sends nothing).
        if engine.peer_count() > 0 { for p in packets { engine.send_packet(p); } }
    }
    engine.set_level(0.0);
    engine.mic.open.store(false, Ordering::Relaxed);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn kinds_come_from_the_m_lines() {
        let sdp = "v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\na=mid:0\r\nm=video 9 UDP/TLS/RTP/SAVPF 96\r\na=mid:1\r\nm=application 9 x\r\na=mid:2\r\n";
        assert_eq!(sdp_kinds(sdp), vec![("0".to_string(), "audio"), ("1".to_string(), "video")]);
    }

    #[test]
    fn ice_servers_keep_only_stun_and_turn() {
        let list: Vec<IceServerIn> = serde_json::from_value(json!([
            { "urls": "stun:stun.example.com:3478" },
            { "urls": ["turn:turn.example.com:3478?transport=udp", "javascript:alert(1)", "http://x"], "username": "u", "credential": "p" },
            { "urls": ["file:///etc/passwd"] },
        ])).unwrap();
        let out = ice_servers(&list);
        assert_eq!(out.len(), 2);
        assert_eq!(out[1].urls, vec!["turn:turn.example.com:3478?transport=udp".to_string()]);
        assert_eq!(out[1].username, "u");
    }

    #[test]
    fn the_microphone_becomes_20ms_opus_packets_and_a_level() {
        let mut p = MicPipeline::new().unwrap();
        let tone: Vec<f32> = (0..RATE as usize).map(|i| (i as f32 * 300.0 * std::f32::consts::TAU / RATE as f32).sin() * 0.4).collect();
        let mut n = 0;
        let mut level = 0.0;
        for chunk in tone.chunks(441) { let (pk, l) = p.capture(chunk); n += pk.len(); level = l; }
        assert!((49..=50).contains(&n), "{n} packets in a second");
        assert!(level > 0.04, "a voice is seen as speaking ({level})");
        // Silence lets the level fall below the line.
        for _ in 0..30 { let (_, l) = p.capture(&[0.0; FRAME]); level = l; }
        assert!(level < 0.04, "{level}");
    }

    #[tokio::test]
    async fn a_voice_message_hears_the_cleaned_microphone_at_its_own_rate() {
        let e = Engine::new(Arc::new(|_| {}));
        let got = Arc::new(Mutex::new(vec![]));
        let g2 = got.clone();
        e.add_tap(Tap::new(7, 16_000, 1600, Box::new(move |c| g2.lock().unwrap().push(c.len()))));
        let (tx, rx) = std::sync::mpsc::sync_channel::<Vec<f32>>(200);
        let e2 = e.clone();
        let h = std::thread::spawn(move || run_mic(e2, rx));
        for _ in 0..100 { tx.send(vec![0.1; FRAME]).unwrap(); }   // one second
        drop(tx);
        h.join().unwrap();
        let chunks = got.lock().unwrap().clone();
        assert!((9..=10).contains(&chunks.len()), "{chunks:?}");   // 16 000 samples = 10 × 1600 (one may still be pending)
        assert!(chunks.iter().all(|n| *n == 1600));
        assert_eq!(e.mic.sent.load(Ordering::Relaxed), 0, "no call: nothing sent");
        assert!(e.remove_tap(7) && e.tap_count() == 0);
    }

    #[test]
    fn lost_packets_are_concealed_not_skipped() {
        let mut enc = opus::Encoder::new(RATE, opus::Channels::Mono, opus::Application::Voip).unwrap();
        enc.set_inband_fec(true).unwrap();
        let mut dec = opus::Decoder::new(RATE, opus::Channels::Mono).unwrap();
        let frame = vec![0.1f32; PACKET];
        let mut out = [0u8; 1500];
        let n = enc.encode_float(&frame, &mut out).unwrap();
        let mut pcm = vec![0f32; 5760];
        // A gap is filled with as many samples as were lost (time does not jump).
        assert_eq!(dec.decode_float(&[], &mut pcm[..PACKET], false).unwrap(), PACKET);
        assert_eq!(dec.decode_float(&out[..n], &mut pcm[..PACKET], true).unwrap(), PACKET);
    }
}
