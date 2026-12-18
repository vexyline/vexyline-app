/**
 * WORK ON YOUR HOSTS (round 37 P3 → round 43 J1): what your hosts are doing
 * for you — assistants answering, coding tasks — live (`job.event`). They are
 * no longer a box of their own: `useHostJobs` gives them as ordinary Jobs rows
 * (the same ring, title, line and Cancel), each marked with a small host icon.
 * Tapping one opens it live (JobCall).
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import { listJobs, cancelHostJob, onHostJobs, startHostTask } from '../../services/server/hostRuns';
import { mergeJob, asJobRow, callLine, answerPrompt } from '../../features/jobs/hostJobs';
import { cmp } from '../../utils/compare';

const EMPTY = [];

export function useHostJobs(active = true) {
  const hosts = useSelector(st => st.instances?.list || EMPTY);
  const [jobs, setJobs] = useState([]);
  const [steps, setSteps] = useState({});   // job id → the latest step label
  const [lines, setLines] = useState({});   // job id → its steps so far (round 45 O1: shown in the row, like any job)
  useEffect(() => {
    if (!active || !hosts.length) return undefined;
    let live = true;
    Promise.all(hosts.map(h => listJobs(h.id, { limit: 15 }).then(list => list.map(j => ({ ...j, instanceId: h.id }))).catch(() => [])))
      .then(all => { if (live) setJobs(all.flat().sort((a, b) => cmp(b.createdAt, a.createdAt)).slice(0, 30)); });
    const off = onHostJobs((instanceId, d) => {
      if (d.job) setJobs(list => mergeJob(list, instanceId, d.job));
      else if (d.e?.label) setSteps(s => ({ ...s, [d.jobId]: d.e.label }));
      const line = d.job ? null : callLine(d);
      if (line && d.jobId) setLines(l => ({ ...l, [d.jobId]: [...(l[d.jobId] || []).slice(-80), line] }));
    });
    return () => { live = false; off(); };
  }, [active, hosts]);
  const cancel = useCallback((row) => {
    cancelHostJob(row.instanceId, row.hostJob.id).then(x => x && setJobs(l => mergeJob(l, row.instanceId, x))).catch(() => {});
  }, []);
  const rows = useMemo(() => {
    const hostNames = Object.fromEntries(hosts.map(h => [h.id, h.name]));
    return jobs.map(j => ({ ...asJobRow(j, steps[j.id], hostNames[j.instanceId]), hostLines: lines[j.id] || null }));
  }, [jobs, steps, hosts, lines]);
  // A task that needs you: your answer continues it (as in its live view).
  const answer = useCallback(async (row, text) => {
    const j = row.hostJob;
    if (!text.trim() || !j?.input?.workspace) return;
    const next = await startHostTask(row.instanceId, { workspace: j.input.workspace, prompt: answerPrompt(j, text.trim()), assistant: j.assistant, allowShell: j.input.allowShell === true });
    if (next) setJobs(l => mergeJob(l, row.instanceId, next));
  }, []);
  return { rows, cancel, answer };
}

/**
 * Your hosts' RUNNING work for a dock (round 52 — the docked bar showed only this phone's jobs):
 * those of one room (`hostRoomId`) or all, without the kinds the dock hides.
 */
export function useHostDockRows({ enabled = true, hostRoomId = null, hideKinds = EMPTY } = {}) {
  const { rows, cancel } = useHostJobs(enabled);
  const list = useMemo(() => rows.filter(r => (r.status === 'running' || r.status === 'queued')
    && (!hostRoomId || r.hostJob?.room === hostRoomId)
    && !hideKinds.includes(r.kind)), [rows, hostRoomId, hideKinds]);
  return { rows: list, cancel };
}

export default useHostJobs;
