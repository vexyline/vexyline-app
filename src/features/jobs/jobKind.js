import { t as tx } from '../../i18n';
/**
 * How each job kind looks in the dock and the Jobs screen. A kind that makes
 * an artifact borrows that artifact's look, so the ring in the dock matches
 * the card it becomes. A new kind = a new entry.
 */
import { artifactKind } from '../notebook/artifactKind';

const KINDS = {
  tts:        { produces: 'audio' },
  ingest:     { produces: 'document' },
  import:     { produces: 'document' },
  research:   { produces: 'report' },
  image:      { produces: 'image' },
  transcribe: { produces: 'transcript' },
  chat:       { produces: 'summary', icon: 'message-circle' },   // llm tone
  assistant:  { produces: 'summary', icon: 'zap' },
  maintenance: { produces: 'workspace', icon: 'refresh-cw' },
  sync:       { produces: 'workspace', icon: 'upload-cloud' },
};

export const JOB_KIND_LABELS = {
  get tts() { return tx('jobs.kind.tts', 'Speech'); },
  get ingest() { return tx('jobs.kind.ingest', 'Import'); },
  get import() { return tx('jobs.kind.import', 'Import'); },
  get research() { return tx('jobs.kind.research', 'Research'); },
  get image() { return tx('jobs.kind.image', 'Photo'); },
  get transcribe() { return tx('jobs.kind.transcribe', 'Transcript'); },
  get chat() { return tx('jobs.kind.chat', 'Reply'); },
  get assistant() { return tx('jobs.kind.assistant', 'New assistant'); },
  get workflow() { return tx('jobs.kind.workflow', 'Workflow'); },
  get maintenance() { return tx('jobs.kind.maintenance', 'Maintenance'); },
  get sync() { return tx('jobs.kind.sync', 'Sync'); },
};
export const jobKindLabel = (kind) => JOB_KIND_LABELS[kind] || kind;

/** A job's status in words (literal keys: they reach the locale files). */
export function jobStatusLabel(status) {
  switch (status) {
    case 'running': return tx('jobs.status.running', 'Running');
    case 'queued': return tx('jobs.status.queued', 'Waiting');
    case 'done': return tx('jobs.status.done', 'Done');
    case 'error': return tx('jobs.status.error', 'Failed');
    case 'cancelled': return tx('jobs.status.cancelled', 'Cancelled');
    case 'interrupted': return tx('jobs.status.interrupted', 'Interrupted');
    case 'paused': return tx('jobs.status.paused', 'Paused');
    default: return status;
  }
}

export function jobKind(kind, status, theme) {
  const def = KINDS[kind] || {};
  const base = artifactKind(def.produces, theme);
  const k = def.icon ? { ...base, icon: def.icon } : base;
  if (status === 'error') return { ...k, color: theme.colors.danger, icon: 'alert-triangle' };
  if (status === 'cancelled' || status === 'interrupted') return { ...k, color: theme.colors.textGhost };
  return k;
}
