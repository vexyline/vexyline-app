/**
 * Speak any text outside a conversation — an artefact's Speak action.
 *
 * Same engine as message audio: streamed synthesis (playback starts on the
 * first segment), the player bar, a 'tts' job in the Notebook, and the text
 * cleaned for speech first (ttsFileService.plan → speechText). A second call
 * for the same id while it's still being made plays/pauses what's ready.
 */
import ttsFileService from '../../services/ttsFileService';
import audioService from '../../services/audioService';
import { startJob, cancelJob } from '../../services/jobs/jobs';
import { speechService } from '../../services/speechService';
import { speechText } from '../../services/language/speechText';
import { loadTrack } from '../../store/slices/playerSlice';

const running = new Map();   // id -> { jobId, segments }

export function speakText({ id, title, text, dispatch, artifactId = null }) {
  if (!text?.trim()) return;
  const current = running.get(id);
  if (current) {
    if (audioService.getTrack()?.id === id) audioService.toggle();
    return;
  }

  // Nothing can render audio files: the system voice reads it live.
  if (!ttsFileService.supportsFileSynthesis) {
    speechService.speak(speechText(text));
    return;
  }

  // artifactId: the entry's screen finds this job to show its progress.
  const job = startJob({ kind: 'tts', title: title || 'Speaking', artifactId });
  const state = { jobId: job.id, segments: [] };
  running.set(id, state);
  let started = false;

  ttsFileService.synthesizeStreaming(text, null, {
    signal: job.signal,
    onProgress: (p) => job.progress(p),
    onSegment: (seg) => {
      state.segments.push(seg);
      if (started) { audioService.enqueue(id, seg); return; }
      started = true;
      const track = { id, uri: seg.uri, title: title || 'Speaking', partial: true, segment: seg, text: String(text || '').slice(0, 20000) };
      dispatch?.(loadTrack(track));
      audioService.play(track);
    },
  }).then((full) => {
    job.done({ result: { durationMillis: full.durationMillis } });
    audioService.endStream(id);
    if (audioService.getTrack()?.id === id) audioService.swap({ id, uri: full.uri, title, durationMillis: full.durationMillis, cues: full.cues, text: full.cues?.length ? null : String(text || '').slice(0, 20000) });
  }).catch((e) => {
    audioService.endStream(id);
    if (job.signal.aborted) job.cancel(); else job.fail(e?.userMessage || e?.message);
  }).finally(() => running.delete(id));
}

export const stopSpeaking = (id) => { const r = running.get(id); if (r) cancelJob(r.jobId); };
