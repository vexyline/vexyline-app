import { useEffect, useState } from 'react';
import { getJob, jobForArtifact, stepsForJob } from '../../db/jobs';
import { snapshotsForJob, snapshotForArtifact } from '../../db/snapshots';

function totalsOf(snaps) {
  const t = { tokensIn: 0, tokensOut: 0, estimated: false, calls: snaps.length };
  snaps.forEach((s) => {
    t.tokensIn += s.usage?.promptTokens || 0;
    t.tokensOut += s.usage?.completionTokens || 0;
    t.estimated = t.estimated || !!s.usage?.estimated;
  });
  t.tokens = t.tokensIn + t.tokensOut;
  return t;
}

/** Artifacts from before jobs existed still get a sensible "made by". */
function legacyEngines(a) {
  if (a.type === 'audio') return [{ kind: 'tts', provider: 'local', model: 'kokoro', voice: a.voiceId }];
  return [];
}

/** Queries only while `enabled` (the sheet is open). */
export function useArtifactProvenance(artifact, enabled) {
  const [state, setState] = useState({ loading: true });
  const id = artifact?.id;
  const jobId = artifact?.jobId;

  useEffect(() => {
    if (!enabled || !artifact) return undefined;
    let alive = true;
    setState(s => ({ ...s, loading: true }));
    (async () => {
      const job = jobId ? await getJob(jobId) : await jobForArtifact(id);
      const [steps, snaps, source] = await Promise.all([
        job ? stepsForJob(job.id) : [],
        job ? snapshotsForJob(job.id) : [],
        snapshotForArtifact(artifact),
      ]);
      const snapByStep = new Map(snaps.filter(s => s.stepId).map(s => [s.stepId, s]));
      const timeline = steps.map(st => ({ ...st, snapshot: snapByStep.get(st.id) || null }));

      const seen = new Map();
      timeline.forEach(st => st.engine && seen.set(JSON.stringify(st.engine), st.engine));
      snaps.forEach(s => s.model && seen.set(`llm:${s.provider}:${s.model}`, {
        kind: 'llm', provider: s.provider, model: s.model, connectionId: s.connectionId,
      }));
      const engines = seen.size ? [...seen.values()] : legacyEngines(artifact);

      if (alive) setState({ loading: false, job, timeline, source, engines, totals: totalsOf(snaps) });
    })().catch((e) => alive && setState({ loading: false, error: e, timeline: [], engines: legacyEngines(artifact) }));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, jobId, enabled]);

  return state;
}
