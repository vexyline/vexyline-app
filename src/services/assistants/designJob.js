/**
 * Designing an assistant is a job: one model call that can take a while on a
 * phone, with a result the user may come back to.
 *
 *   start → step "Design" (model) → step "Check" (review) → done
 *
 * The job runs outside the editor. Closing the editor does not cancel it:
 * the dock in the Notebook shows it, and when it finishes, tapping it opens
 * the editor with the result (AssistantEditor { draftJobId }). The result —
 * blueprint, review, which connection answered, why it fell back — is stored
 * in the job's `result`, so it survives the live row leaving the dock and an
 * app restart.
 */
import { startJob } from '../jobs/jobs';
import { generateBlueprint } from '../../features/assistants/generate';
import { reviewBlueprint } from '../../features/assistants/blueprint';
import { getJob } from '../../db/jobs';

export function startAssistantDesign({
  prompt = '', previous = null, instruction = '', connectionId = null, model = null, localModelId = null, tiers = null,
}) {
  const refining = !!previous && !!instruction.trim();
  const job = startJob({
    kind: 'assistant',
    title: refining ? `Update ${previous.name || 'assistant'}` : 'New assistant',
    params: { prompt: prompt.slice(0, 500), instruction: instruction.slice(0, 500), connectionId, model },
  });

  (async () => {
    try {
      const out = await job.step({ kind: 'draft', label: refining ? 'Applying change' : 'Designing' }, async (ctx) => {
        job.detail(refining ? instruction.slice(0, 60) : prompt.slice(0, 60));
        const r = await generateBlueprint({
          prompt, previous, instruction, connectionId, model, localModelId, tiers, signal: ctx.signal,
          onActivity: (a) => job.detail(a),
        });
        ctx.note({ source: r.source, answeredBy: r.answeredBy, error: r.error });
        return r;
      });
      const review = await job.step({ kind: 'plan', label: 'Checking' }, async (ctx) => {
        const items = reviewBlueprint(out.blueprint, { raw: out.raw, source: out.source });
        ctx.note({ items: items.length });
        return items;
      });
      job.done({
        result: {
          blueprint: out.blueprint,
          raw: out.raw,
          source: out.source,
          answeredBy: out.answeredBy,
          error: out.error,
          review,
          refining,
        },
      });
    } catch (e) {
      if (job.signal.aborted || e?.name === 'AbortError') job.cancel();
      else job.fail(e);
    }
  })();

  return job;
}

/** A finished design, from memory or disk. null when missing or not done. */
export async function loadDesign(jobId) {
  const row = await getJob(jobId).catch(() => null);
  return row?.status === 'done' ? row.result || null : null;
}
