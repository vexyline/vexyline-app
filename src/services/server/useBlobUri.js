/**
 * A picture on a host, as a local file (round 42 H1/U2/U3): a server's
 * header, an assistant's header, a member's avatar — downloaded once into
 * the app's documents (blobs.localFile keeps it), then shown offline too.
 *
 *   const uri = useBlobUri(instanceId, hash)   // null until it is here
 */
import { useEffect, useState } from 'react';
import { localFile } from './blobs';

const known = new Map();   // hash → uri (this run)

export function useBlobUri(instanceId, hash) {
  const [uri, setUri] = useState(() => (hash ? known.get(hash) || null : null));
  useEffect(() => {
    if (!hash || !instanceId) { setUri(null); return undefined; }
    if (known.has(hash)) { setUri(known.get(hash)); return undefined; }
    let live = true;
    localFile(instanceId, { hash, mime: 'image/jpeg' }).then((u) => { if (u) known.set(hash, u); if (live) setUri(u || null); }).catch(() => {});
    return () => { live = false; };
  }, [instanceId, hash]);
  return uri;
}

export default useBlobUri;
