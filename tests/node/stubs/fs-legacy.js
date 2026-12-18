// expo-file-system/legacy for tests: transfers over fetch onto node:fs.
import fs from 'node:fs';
import path from 'node:path';

export const copyAsync = undefined;
export const FileSystemUploadType = { BINARY_CONTENT: 0, MULTIPART: 1 };
const toPath = (uri) => String(uri).replace(/^file:\/\//, '');

export async function downloadAsync(url, dest, { headers } = {}) {
  const r = await fetch(url, { headers });
  const buf = Buffer.from(await r.arrayBuffer());
  if (r.status === 200) { fs.mkdirSync(path.dirname(toPath(dest)), { recursive: true }); fs.writeFileSync(toPath(dest), buf); }
  return { status: r.status, uri: dest, headers: Object.fromEntries(r.headers.entries()) };
}

export async function uploadAsync(url, uri, { httpMethod = 'POST', headers } = {}) {
  const r = await fetch(url, { method: httpMethod, headers, body: fs.readFileSync(toPath(uri)) });
  return { status: r.status, body: await r.text(), headers: Object.fromEntries(r.headers.entries()) };
}
