/**
 * A person's picture on a host (round 46 K4) — for the call pill, the call
 * screen, ringing circles: the copy a member list already has, else the file
 * by its hash (downloaded once, kept), else nothing (their colour + letter).
 */
import { useEffect, useState } from 'react';
import { localFile } from '../../services/server/blobs';
import { memberListsOn } from '../../services/server/serverSync';

const known = new Map();   // hash → local uri

export function picFromMembers(instanceId, accountId) {
  for (const [, list] of memberListsOn(instanceId)) {
    const m = (list || []).find(x => x.id === accountId);
    if (m?.avatarUri) return m.avatarUri;
  }
  return null;
}

export function useAccountPic(instanceId, accountId, hash = null) {
  const first = (hash && known.get(hash)) || (instanceId && accountId ? picFromMembers(instanceId, accountId) : null);
  const [uri, setUri] = useState(first);
  useEffect(() => {
    if (first) { setUri(first); return undefined; }
    if (!hash || !instanceId) { setUri(null); return undefined; }
    let alive = true;
    localFile(instanceId, { hash, mime: 'image/jpeg' }).then((u) => { if (u) known.set(hash, u); if (alive) setUri(u || null); }).catch(() => {});
    return () => { alive = false; };
  }, [instanceId, accountId, hash, first]);
  return uri;
}
