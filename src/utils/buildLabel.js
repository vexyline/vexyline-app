/**
 * The build as one short label (round 80): version · commit — or, for a build made without its git
 * history (it said "unknown" on the web app), version · the day it was built.
 */
import { BUILD_INFO } from '../generated/buildInfo';

export function buildLabel(info = BUILD_INFO) {
  const commit = info.commit && info.commit !== 'unknown' ? info.commit : null;
  const day = info.builtAt ? new Date(info.builtAt).toISOString().slice(0, 10) : null;
  return [info.version, commit || day].filter(Boolean).join(' · ');
}
