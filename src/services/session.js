/**
 * One id per app run, stamped on facts, artifacts and snapshots so a
 * conversation's work can be traced back to the session that produced it
 * (framework v2: source.session_id).
 */
import { generateLocalId } from '../utils/guestId';

export const SESSION_ID = `sess_${generateLocalId()}`;
export const sessionStartedAt = new Date().toISOString();
