//! Two engines, two real connections over this computer's network, no sound card: a tone into one
//! microphone is heard by the other (round 134).

use super::audio::{FRAME, RATE};
use super::engine::{run_mic, Engine};
use serde_json::Value;
use std::sync::{Arc, Mutex};
use std::time::Duration;
use webrtc::peer_connection::RTCIceCandidateInit;

type Inbox = Arc<Mutex<Vec<Value>>>;

fn engine() -> (Arc<Engine>, Inbox) {
    let inbox: Inbox = Arc::new(Mutex::new(vec![]));
    let i2 = inbox.clone();
    (Engine::new(Arc::new(move |v| i2.lock().unwrap().push(v))), inbox)
}

async fn trade_candidates(from: &Inbox, to: &Arc<Engine>, to_id: &str) {
    let list: Vec<Value> = from.lock().unwrap().drain(..).filter(|v| v["type"] == "icecandidate").collect();
    for c in list {
        let init = RTCIceCandidateInit { candidate: c["candidate"].as_str().unwrap().to_string(), sdp_mline_index: Some(0), ..Default::default() };
        let _ = to.add_ice(to_id, init).await;
    }
}

fn energy(e: &Arc<Engine>) -> f32 {
    let mut out = vec![0f32; FRAME * 10];
    e.mixer.lock().unwrap().fill(&mut out, 1.0);
    out.iter().map(|s| s * s).sum::<f32>() / out.len() as f32
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn a_voice_goes_from_one_computer_to_the_other() {
    let (a, a_in) = engine();
    let (b, b_in) = engine();
    a.create("pa", &[]).await.unwrap();
    b.create("pb", &[]).await.unwrap();

    // A offers, like mediaEngine's later joiner: an audio slot holding the microphone, and video.
    let txs = a.add_transceiver("pa", "audio", "sendrecv", true, true).await.unwrap();
    assert_eq!(txs[0].kind, "audio");
    a.add_transceiver("pa", "video", "sendrecv", false, false).await.unwrap();
    let offer = a.set_local("pa").await.unwrap();
    assert_eq!(offer.kind, "offer");
    assert_eq!(offer.signaling, "have-local-offer");
    assert!(offer.sdp.contains("opus/48000/2"));

    // B answers; the offered audio slot is B's to send on too (bindSlots).
    let got = b.set_remote("pb", "offer", offer.sdp.clone()).await.unwrap();
    assert_eq!(got.signaling, "have-remote-offer");
    assert!(got.transceivers.iter().any(|t| t.kind == "audio"));
    let audio_ix = got.transceivers.iter().find(|t| t.kind == "audio").unwrap().index;
    b.set_sender("pb", audio_ix, Some(true), Some(true), None).expect("slot");
    let answer = b.set_local("pb").await.unwrap();
    assert_eq!(answer.kind, "answer");
    assert_eq!(answer.signaling, "stable");
    assert!(answer.sdp.contains("a=sendrecv"), "the answer sends audio back");
    a.set_remote("pa", "answer", answer.sdp.clone()).await.unwrap();

    // Candidates both ways until connected.
    let mut connected = false;
    for _ in 0..100 {
        trade_candidates(&a_in, &b, "pb").await;
        trade_candidates(&b_in, &a, "pa").await;
        tokio::time::sleep(Duration::from_millis(100)).await;
        connected = b_in.lock().unwrap().iter().any(|v| v["type"] == "connectionstate" && v["state"] == "connected")
            || a_in.lock().unwrap().iter().any(|v| v["type"] == "connectionstate" && v["state"] == "connected");
        if connected { break; }
    }
    assert!(connected, "the two connected");

    // A's microphone: two seconds of a 300 Hz tone, at the pace a device gives it.
    let (tx, rx) = std::sync::mpsc::sync_channel::<Vec<f32>>(100);
    let a2 = a.clone();
    let mic = std::thread::spawn(move || run_mic(a2, rx));
    let tone: Vec<f32> = (0..RATE as usize * 3).map(|i| (i as f32 * 300.0 * std::f32::consts::TAU / RATE as f32).sin() * 0.4).collect();
    let mut heard = 0f32;
    for (n, chunk) in tone.chunks(FRAME).enumerate() {
        tx.send(chunk.to_vec()).unwrap();
        tokio::time::sleep(Duration::from_millis(10)).await;
        if n % 10 == 9 { heard = heard.max(energy(&b)); }
    }
    drop(tx);
    mic.join().unwrap();
    assert!(a.mic.sent.load(std::sync::atomic::Ordering::Relaxed) > 50, "packets went out");
    assert!(b_in.lock().unwrap().iter().any(|v| v["type"] == "track" && v["kind"] == "audio"), "B saw A's audio track");
    assert!(heard > 0.001, "B heard the tone (energy {heard})");

    // Muted (the slot no longer holds the microphone): nothing more is sent.
    a.set_sender("pa", 0, Some(false), None, None).unwrap();
    let before = a.mic.sent.load(std::sync::atomic::Ordering::Relaxed);
    let (tx, rx) = std::sync::mpsc::sync_channel::<Vec<f32>>(100);
    let a3 = a.clone();
    let mic = std::thread::spawn(move || run_mic(a3, rx));
    for chunk in tone.chunks(FRAME).take(50) { tx.send(chunk.to_vec()).unwrap(); }
    drop(tx);
    mic.join().unwrap();
    tokio::time::sleep(Duration::from_millis(200)).await;
    assert_eq!(a.mic.sent.load(std::sync::atomic::Ordering::Relaxed), before, "muted sends nothing");

    // Shown muted on B's side: A's voice is not played there.
    let key = b_in.lock().unwrap().iter().find(|v| v["type"] == "track").unwrap()["track"].as_str().unwrap().to_string();
    b.set_remote_enabled(&key, false);
    assert_eq!(energy(&b), 0.0);

    a.close_all().await;
    b.close_all().await;
    assert_eq!(a.peer_count(), 0);
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn an_offer_during_our_own_is_answered_after_a_rollback() {
    // Perfect negotiation's polite side: an offer arrives while ours is out.
    let (a, _) = engine();
    let (b, _) = engine();
    a.create("x", &[]).await.unwrap();
    b.create("y", &[]).await.unwrap();
    a.add_transceiver("x", "audio", "sendrecv", false, true).await.unwrap();
    b.add_transceiver("y", "audio", "sendrecv", false, true).await.unwrap();
    let _ours = a.set_local("x").await.unwrap();
    let theirs = b.set_local("y").await.unwrap();
    let r = a.set_remote("x", "offer", theirs.sdp).await.unwrap();
    assert_eq!(r.signaling, "have-remote-offer");
    let ans = a.set_local("x").await.unwrap();
    assert_eq!(ans.kind, "answer");
    a.close_all().await;
    b.close_all().await;
}

#[tokio::test]
async fn bad_input_is_refused() {
    let (a, _) = engine();
    assert!(a.create("", &[]).await.is_err());
    assert!(a.set_local("missing").await.is_err());
    a.create("z", &[]).await.unwrap();
    assert!(a.set_remote("z", "weird", "v=0".into()).await.is_err());
    assert!(a.set_remote("z", "offer", "x".repeat(70_000)).await.is_err());
    assert!(a.set_sender("z", 9, Some(true), None, None).is_err());
    a.close_all().await;
}

/// A browser's WebRTC on the other side (libwebrtc through Node — tests-support/wrtc-peer.mjs).
/// Runs when VX_WRTC_PEER names that script (with @roamhq/wrtc installed); otherwise says so and passes.
#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn a_browser_hears_us_and_we_hear_it_both_ways() {
    let Ok(script) = std::env::var("VX_WRTC_PEER") else { eprintln!("VX_WRTC_PEER not set: libwebrtc interop skipped"); return };
    for we_offer in [true, false] {
        interop(&script, we_offer).await;
    }
}

async fn interop(script: &str, we_offer: bool) {
    use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
    let mut child = tokio::process::Command::new("node").arg(script)
        .stdin(std::process::Stdio::piped()).stdout(std::process::Stdio::piped()).kill_on_drop(true).spawn().expect("node");
    let mut stdin = child.stdin.take().unwrap();
    let mut lines = BufReader::new(child.stdout.take().unwrap()).lines();
    let (tx, mut from_node) = tokio::sync::mpsc::unbounded_channel::<Value>();
    tokio::spawn(async move { while let Ok(Some(l)) = lines.next_line().await { if let Ok(v) = serde_json::from_str::<Value>(&l) { let _ = tx.send(v); } } });
    async fn wait_for(rx: &mut tokio::sync::mpsc::UnboundedReceiver<Value>, kind: &'static str) -> (Value, Vec<Value>) {
        let mut held = vec![];
        loop {
            let v = tokio::time::timeout(Duration::from_secs(10), rx.recv()).await.expect(kind).expect("node ended");
            assert_ne!(v["type"], "error", "{v}");
            if v["type"] == kind { return (v, held); }
            held.push(v);
        }
    }
    async fn say(stdin: &mut tokio::process::ChildStdin, v: Value) { stdin.write_all(format!("{v}\n").as_bytes()).await.unwrap(); }

    let (a, a_in) = engine();
    let seen: Arc<Mutex<usize>> = Arc::new(Mutex::new(0));
    let s2 = seen.clone();
    a.set_video_sink(Some(Arc::new(move |_id: &str, jpg: &[u8]| { if jpg.starts_with(&[0xFF, 0xD8]) { *s2.lock().unwrap() += 1; } })));
    a.create("w", &[]).await.unwrap();
    let mut early: Vec<Value> = vec![];
    if we_offer {
        a.add_transceiver("w", "audio", "sendrecv", true, true).await.unwrap();
        let txs = a.add_transceiver("w", "video", "sendrecv", false, true).await.unwrap();
        let vix = txs.iter().find(|t| t.kind == "video").unwrap().index;
        a.set_sender("w", vix, None, Some(true), Some(Some("cam-i".into()))).unwrap();
        let offer = a.set_local("w").await.unwrap();
        say(&mut stdin, serde_json::json!({ "cmd": "offer", "sdp": offer.sdp })).await;
        let (ans, held) = wait_for(&mut from_node, "answer").await;
        early.extend(held);
        a.set_remote("w", "answer", ans["sdp"].as_str().unwrap().to_string()).await.unwrap();
    } else {
        say(&mut stdin, serde_json::json!({ "cmd": "makeOffer" })).await;
        let (off, held) = wait_for(&mut from_node, "offer").await;
        early.extend(held);
        let got = a.set_remote("w", "offer", off["sdp"].as_str().unwrap().to_string()).await.unwrap();
        let ix = got.transceivers.iter().find(|t| t.kind == "audio").expect("an audio slot").index;
        assert!(got.transceivers.iter().any(|t| t.kind == "video"), "the browser's video slot is seen as video");
        a.set_sender("w", ix, Some(true), Some(true), None).unwrap();
        a.set_direction("w", ix, "sendrecv").await.unwrap();
        let vix = got.transceivers.iter().find(|t| t.kind == "video").unwrap().index;
        a.set_sender("w", vix, None, Some(true), Some(Some("cam-i".into()))).unwrap();
        a.set_direction("w", vix, "sendrecv").await.unwrap();
        let ans = a.set_local("w").await.unwrap();
        assert!(ans.sdp.contains("a=sendrecv"));
        say(&mut stdin, serde_json::json!({ "cmd": "answer", "sdp": ans.sdp })).await;
    }
    for v in early { if v["type"] == "candidate" { let _ = a.add_ice("w", RTCIceCandidateInit { candidate: v["candidate"].as_str().unwrap().into(), sdp_mid: v["sdpMid"].as_str().map(String::from), sdp_mline_index: v["sdpMLineIndex"].as_u64().map(|x| x as u16), ..Default::default() }).await; } }

    // The microphone: a 300 Hz tone, while candidates go both ways.
    let (mtx, mrx) = std::sync::mpsc::sync_channel::<Vec<f32>>(100);
    let a2 = a.clone();
    let mic = std::thread::spawn(move || run_mic(a2, mrx));
    let tone: Vec<f32> = (0..RATE as usize * 4).map(|i| (i as f32 * 300.0 * std::f32::consts::TAU / RATE as f32).sin() * 0.4).collect();
    let a_cam = a.clone();
    let cam = tokio::spawn(async move { camera_for(&a_cam, "cam-i", 100).await });
    let mut connected = false;
    let mut we_heard = 0f32;
    for (n, chunk) in tone.chunks(FRAME).enumerate() {
        let _ = mtx.send(chunk.to_vec());
        for c in a_in.lock().unwrap().drain(..).collect::<Vec<_>>() {
            if c["type"] == "icecandidate" { say(&mut stdin, serde_json::json!({ "cmd": "candidate", "candidate": c["candidate"], "sdpMid": "0", "sdpMLineIndex": 0 })).await; }
            if c["type"] == "connectionstate" && c["state"] == "connected" { connected = true; }
        }
        while let Ok(v) = from_node.try_recv() {
            if v["type"] == "candidate" {
                let _ = a.add_ice("w", RTCIceCandidateInit { candidate: v["candidate"].as_str().unwrap().into(), sdp_mid: v["sdpMid"].as_str().map(String::from), sdp_mline_index: v["sdpMLineIndex"].as_u64().map(|x| x as u16), ..Default::default() }).await;
            }
        }
        tokio::time::sleep(Duration::from_millis(10)).await;
        if n % 10 == 9 && n > 150 { we_heard = we_heard.max(energy(&a)); }
    }
    drop(mtx);
    mic.join().unwrap();
    cam.await.unwrap();
    say(&mut stdin, serde_json::json!({ "cmd": "report" })).await;
    let (rep, _) = wait_for(&mut from_node, "report").await;
    let they_heard = rep["heard"].as_f64().unwrap_or(0.0);
    let they_saw = rep["pictures"].as_u64().unwrap_or(0);
    let we_saw = *seen.lock().unwrap();
    eprintln!("interop (we offer: {we_offer}): connected {connected}, we heard {we_heard}, they heard {they_heard}; we saw {we_saw} pictures, they saw {they_saw} ({})", rep["pictureSize"]);
    assert!(they_saw >= 20, "libwebrtc decoded our VP8 ({they_saw} frames)");
    assert_eq!(rep["pictureSize"], "320x240");
    assert!(we_saw >= 10, "we showed libwebrtc's video ({we_saw} pictures)");
    assert!(connected, "connected to libwebrtc");
    assert!(they_heard > 0.001, "libwebrtc heard our tone ({they_heard})");
    assert!(we_heard > 0.001, "we heard libwebrtc's tone ({we_heard})");
    say(&mut stdin, serde_json::json!({ "cmd": "quit" })).await;
    a.close_all().await;
}

/// A synthetic camera: a moving gradient, as tight I420.
pub fn moving_picture(w: u32, h: u32, t: u32) -> Vec<u8> {
    let (cw, ch) = (w.div_ceil(2), h.div_ceil(2));
    let mut b = vec![128u8; (w * h + 2 * cw * ch) as usize];
    for y in 0..h { for x in 0..w { b[(y * w + x) as usize] = ((x * 2 + y + t * 6) % 256) as u8; } }
    b
}

/// Feeds a picture into an engine like the capture thread does (no camera here).
async fn camera_for(e: &Arc<Engine>, picture: &str, frames: u32) {
    let mut s = super::video::Sender::new(24, 600_000, 48);
    for t in 0..frames {
        if e.video_wanted(picture) {
            if let Some((data, _)) = s.encode(&moving_picture(320, 240, t), 320, 240, e.take_keyframe(picture)) {
                e.send_video(picture, data, Duration::from_millis(41));
            }
        }
        tokio::time::sleep(Duration::from_millis(41)).await;
    }
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn a_camera_goes_from_one_computer_to_the_other() {
    let (a, a_in) = engine();
    let (b, b_in) = engine();
    let seen: Arc<Mutex<Vec<(String, usize)>>> = Arc::new(Mutex::new(vec![]));
    let s2 = seen.clone();
    b.set_video_sink(Some(Arc::new(move |id: &str, jpg: &[u8]| { assert_eq!(&jpg[..2], &[0xFF, 0xD8]); s2.lock().unwrap().push((id.to_string(), jpg.len())); })));
    a.create("va", &[]).await.unwrap();
    b.create("vb", &[]).await.unwrap();
    a.add_transceiver("va", "audio", "sendrecv", false, true).await.unwrap();
    let txs = a.add_transceiver("va", "video", "sendrecv", false, true).await.unwrap();
    let vix = txs.iter().find(|t| t.kind == "video").unwrap().index;
    let offer = a.set_local("va").await.unwrap();
    assert!(offer.sdp.contains("VP8/90000"));
    assert!(!offer.sdp.contains("H264") && !offer.sdp.contains("VP9"), "only what we can decode is offered");
    b.set_remote("vb", "offer", offer.sdp).await.unwrap();
    let answer = b.set_local("vb").await.unwrap();
    a.set_remote("va", "answer", answer.sdp).await.unwrap();
    for _ in 0..100 {
        trade_candidates(&a_in, &b, "vb").await;
        trade_candidates(&b_in, &a, "va").await;
        tokio::time::sleep(Duration::from_millis(100)).await;
        if a_in.lock().unwrap().iter().any(|v| v["type"] == "connectionstate" && v["state"] == "connected") { break; }
    }
    // Nothing carries the camera yet: it isn't even encoded.
    assert!(!a.video_wanted("cam-1"));
    a.set_sender("va", vix, None, Some(true), Some(Some("cam-1".into()))).unwrap();
    assert!(a.video_wanted("cam-1"));
    assert!(a.take_keyframe("cam-1"), "a slot that starts carrying a picture asks for a keyframe");
    camera_for(&a, "cam-1", 60).await;
    tokio::time::sleep(Duration::from_millis(300)).await;
    let got = seen.lock().unwrap().clone();
    assert!(b_in.lock().unwrap().iter().any(|v| v["type"] == "track" && v["kind"] == "video"), "B saw A's video track");
    assert!(got.len() >= 10, "B showed A's camera ({} pictures)", got.len());
    // Hidden on B (camera tile not shown): no more pictures made.
    let key = got[0].0.clone();
    b.set_remote_enabled(&key, false);
    let before = seen.lock().unwrap().len();
    camera_for(&a, "cam-1", 15).await;
    assert!(seen.lock().unwrap().len() <= before + 1, "a hidden picture is not drawn");
    // Round 137: a viewer's keyframe request (PLI) → the picture starts again from a keyframe at once.
    // (B's receiver already asked once when it started — through the interceptor, end to end.)
    let real = a.keyframe_requests.load(std::sync::atomic::Ordering::Relaxed);
    eprintln!("keyframe requests B sent A over the wire: {real}");
    while a.take_keyframe("cam-1") {}
    a.keyframe_asked("va");
    assert!(a.take_keyframe("cam-1"), "a keyframe request is answered with a keyframe");
    assert_eq!(a.keyframe_requests.load(std::sync::atomic::Ordering::Relaxed), real + 1);
    a.keyframe_asked("nobody");
    assert!(!a.take_keyframe("cam-1"), "a connection that carries nothing: nothing to restart");
    // Pictures are made the size of their view.
    a.set_view("cam-1", 1280, 720);
    assert_eq!(a.view_of("cam-1"), Some((1280, 720)));
    a.set_view("cam-1", 0, 0);
    assert_eq!(a.view_of("cam-1"), None);
    // Camera out of the slot: nothing more is sent.
    a.set_sender("va", vix, None, None, Some(None)).unwrap();
    assert!(!a.video_wanted("cam-1"));
    a.close_all().await;
    b.close_all().await;
}

/// Round 137: the last interceptor lets keyframe requests — and only them — reach the app.
#[test]
fn only_keyframe_requests_reach_the_app() {
    use rtc::interceptor::{Attribute, AttributedPacket, Packet, TaggedPacket};
    use rtc::rtcp::payload_feedbacks::picture_loss_indication::PictureLossIndication;
    use rtc::rtcp::receiver_report::ReceiverReport;
    use rtc::sansio::Protocol;
    let mut k = super::engine::KeyframeRequests::default();
    let tagged = |p: Vec<Box<dyn rtc::rtcp::Packet>>| TaggedPacket { now: std::time::Instant::now(), transport: Default::default(), message: AttributedPacket::new(Packet::Rtcp(p)) };
    k.handle_read(tagged(vec![Box::new(ReceiverReport::default())])).unwrap();
    assert!(k.poll_read().is_none(), "a report stays with the interceptors");
    k.handle_read(tagged(vec![Box::new(ReceiverReport::default()), Box::new(PictureLossIndication { sender_ssrc: 1, media_ssrc: 2 })])).unwrap();
    let out = k.poll_read().expect("the PLI goes on");
    assert!(out.message.has(&Attribute::DeliverToApplication));
    let Packet::Rtcp(p) = &out.message.packet else { panic!("rtcp") };
    assert_eq!(p.len(), 1, "only the request");
}
