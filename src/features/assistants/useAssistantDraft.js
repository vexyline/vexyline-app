/**
 * State for the one-prompt flow: create → (refine)* → save.
 *
 * Generation is a JOB (services/assistants/designJob.js), not a promise owned
 * by this screen. Leaving the editor does not cancel it; the Notebook's dock
 * shows it, and opening it later lands here with `draftJobId`, which loads the
 * stored result. Stop = cancel the job.
 *
 * `patch` is a plain merge on purpose. Normalising on every keystroke trims
 * the trailing space you just typed; normalisation happens once, on save.
 * `review` is recomputed from the current blueprint, so a "missing" marker
 * disappears as soon as the field is filled.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import { startAssistantDesign, loadDesign } from '../../services/assistants/designJob';
import { cancelJob, whenFinished } from '../../services/jobs/jobs';
import { reviewBlueprint } from './blueprint';

export function useAssistantDraft(initial = null, { draftJobId = null, connectionId = null, model = null, localModelId = null, tiers = null } = {}) {
  const [blueprint, setBlueprint] = useState(initial);
  const [raw, setRaw] = useState(null);
  const [phase, setPhase] = useState(draftJobId ? 'loading' : 'idle');   // idle | loading | working | error
  const [outcome, setOutcome] = useState(null);   // { source, error, answeredBy }
  const [jobId, setJobId] = useState(null);
  const alive = useRef(true);
  const current = useRef(null);                    // job id whose result we want
  const latest = useRef(blueprint);
  latest.current = blueprint;
  // What to design WITH: the editor's "Answers with" choice.
  const conn = useRef(null);
  conn.current = { connectionId, model, localModelId, tiers };

  useEffect(() => () => { alive.current = false; }, []);

  const apply = useCallback((result) => {
    if (!result) return;
    if (result.source !== 'unchanged') setBlueprint(result.blueprint);
    setRaw(result.raw || null);
    setOutcome({ source: result.source, error: result.error || null, answeredBy: result.answeredBy || null });
  }, []);

  // Opened from the dock: load a finished design.
  useEffect(() => {
    if (!draftJobId) return;
    loadDesign(draftJobId).then((r) => {
      if (!alive.current) return;
      apply(r);
      setPhase(r ? 'idle' : 'error');
    });
  }, [draftJobId, apply]);

  const follow = useCallback((id) => {
    current.current = id;
    setJobId(id);
    setPhase('working');
    whenFinished(id).then((settled) => {
      if (!alive.current || current.current !== id) return;
      current.current = null;
      setJobId(null);
      if (settled?.status === 'done') { apply(settled.result); setPhase('idle'); }
      else if (settled?.status === 'error') {
        setOutcome({ source: null, error: settled.error, answeredBy: null });
        setPhase('error');
      } else setPhase('idle');
    });
  }, [apply]);

  const create = useCallback((prompt) => {
    if (!prompt?.trim() || current.current) return;
    setOutcome(null);
    follow(startAssistantDesign({ prompt, ...conn.current }).id);
  }, [follow]);

  const refine = useCallback((instruction) => {
    if (!latest.current || !instruction?.trim() || current.current) return;
    follow(startAssistantDesign({
      previous: latest.current, instruction, ...conn.current,
    }).id);
  }, [follow]);

  const stop = useCallback(() => {
    if (current.current) cancelJob(current.current);
  }, []);

  const patch = useCallback((fields) => {
    setBlueprint(bp => (bp ? { ...bp, ...fields } : bp));
  }, []);

  const reset = useCallback(() => {
    if (current.current) cancelJob(current.current);
    current.current = null;
    setBlueprint(null);
    setRaw(null);
    setOutcome(null);
    setPhase('idle');
  }, []);

  const live = useSelector(st => (jobId ? st.jobs.byId[jobId] : null));
  const review = useMemo(
    () => reviewBlueprint(blueprint, { raw, source: outcome?.source }),
    [blueprint, raw, outcome?.source],
  );

  return {
    blueprint, phase, outcome, review, jobId,
    status: live ? [live.stepLabel, live.detail].filter(Boolean).join(' · ') : null,
    working: phase === 'working',
    loading: phase === 'loading',
    // Legacy field: 'offline' | 'unchanged' | null
    notice: outcome?.source === 'heuristic' ? 'offline' : outcome?.source === 'unchanged' ? 'unchanged' : null,
    create, refine, stop, patch, reset,
  };
}

export default useAssistantDraft;
