/**
 * Asking the user before an assistant does something with consequences —
 * today: running a command on a machine (run_command).
 *
 * The request appears in the conversation as a private card with Approve /
 * Deny; the tool waits for the answer. No answer in APPROVAL_TIMEOUT → denied.
 * Nothing runs without an explicit Approve.
 */
import { messageStore } from '../db/store';
import { generateLocalId } from '../utils/guestId';

export const APPROVAL_TIMEOUT_MS = 3 * 60 * 1000;
const pending = new Map();   // id -> { resolve, timer, roomId, messageId }

/** → Promise<boolean> */
export function requestApproval({ roomId, title, detail, assistant, signal = null, kind = 'command', meta = null }) {
  const id = `appr_${generateLocalId()}`;
  const messageId = generateLocalId();
  return new Promise((resolve) => {
    // Cancel means stop: stopping the reply withdraws the question at once
    // (it used to wait out the full timeout).
    if (signal?.aborted) { resolve(false); return; }
    signal?.addEventListener?.('abort', () => pending.get(id)?.resolve(false, 'cancelled'), { once: true });
    const settle = (ok, why) => {
      const p = pending.get(id);
      if (!p) return;
      clearTimeout(p.timer);
      pending.delete(id);
      if (roomId) messageStore.patch(roomId, messageId, { approval: { id, title, detail, kind, ...(meta ? { meta } : {}), status: ok ? 'approved' : (why || 'denied') } });
      if (why === 'cancelled') { resolve(false); return; }
      resolve(ok);
    };
    const timer = setTimeout(() => settle(false, 'expired'), APPROVAL_TIMEOUT_MS);
    pending.set(id, { resolve: settle, timer, roomId, messageId });
    if (signal?.aborted) settle(false, 'cancelled');
    if (roomId) {
      messageStore.add(roomId, {
        id: messageId, clientMessageId: messageId, role: 'assistant', isOwn: false, ephemeral: true,
        userId: assistant?.id || null, displayName: assistant?.name || 'Assistant', avatarColor: assistant?.avatarColor || null,
        originalText: title, createdAt: new Date().toISOString(),
        approval: { id, title, detail, kind, ...(meta ? { meta } : {}), status: 'pending' },
      });
    }
  });
}

/** The user's answer (from the card). */
export function answerApproval(id, ok) {
  const p = pending.get(id);
  if (p) p.resolve(!!ok);
}

export const pendingApprovals = () => [...pending.keys()];

// ── Approval policy for commands (assistant setting "Ask before running") ───
//
//   always  every command asks (the default)
//   risky   only commands that change or delete things, install, push,
//           reach the network to send, or run as another user ask
//   never   nothing asks — the assistant works on its own
//
// In every mode, CRITICAL commands still ask: wiping a disk or the home
// folder, formatting, fork bombs, shutting the machine down, piping a
// download into a shell. That line is not a setting.

export const APPROVAL_MODES = ['always', 'risky', 'never'];
export const approvalModeOf = (assistant) => (APPROVAL_MODES.includes(assistant?.commandApproval) ? assistant.commandApproval : 'always');

const CRITICAL = [
  [/\brm\s+(?:--?[a-zA-Z-]+\s+)*-[a-zA-Z]*[rR][a-zA-Z]*\s+(?:--?[a-zA-Z-]+\s+)*(?:\/|~\/?|\*|\$HOME\/?|\/\*)(?:\s|$|;|&)/, 'deletes a root, home or wildcard folder recursively'],
  [/--no-preserve-root\b/, 'deletes the root folder'],
  [/\bmkfs(\.\w+)?\b|\bformat\s+[a-z]:|\bdiskpart\b/i, 'formats a disk'],
  [/\bdd\b[^|;&]*\bof=\/dev\//, 'writes raw to a device'],
  [/>\s*\/dev\/(sd|nvme|disk|hd)/, 'overwrites a device'],
  [/:\(\)\s*\{\s*:\s*\|\s*:\s*&\s*\}\s*;\s*:/, 'fork bomb'],
  [/\b(shutdown|reboot|halt|poweroff)\b|\binit\s+[06]\b/, 'shuts down or restarts the machine'],
  [/\b(curl|wget)\b[^|;&]*\|\s*(sudo\s+)?(sh|bash|zsh|python3?)\b/, 'runs a downloaded script'],
  [/\bchmod\s+-R\s+777\s+\/(\s|$)|\bchown\s+-R\s+\S+\s+\/(\s|$)/, 'changes permissions of the whole system'],
  [/shutil\.rmtree\(\s*(['"]\/['"]|os\.path\.expanduser\(\s*['"]~['"]\s*\)|Path\.home\(\))/, 'deletes the root or home folder'],
];
const RISKY = [
  [/(^|[\s;&|(])(rm|rmdir|del|erase|unlink|shred|truncate)\s/, 'deletes files'],
  [/(^|[\s;&|(])(mv|move|rename|ren)\s/, 'moves or renames files'],
  [/(^|[\s;&|(])(chmod|chown|chgrp|icacls|attrib)\s/, 'changes permissions'],
  [/(^|[\s;&|(])(sudo|su|doas|runas)\s/, 'runs as another user'],
  [/(^|[\s;&|(])(kill|pkill|killall|taskkill)\s/, 'stops processes'],
  [/\bgit\s+(push|reset|clean|rebase|merge|commit|checkout\s+--|restore|stash\s+(drop|clear)|branch\s+-D|tag\s+-d)\b/, 'changes the repository'],
  [/\b(npm|pnpm|yarn|pip3?|pipx|cargo|gem|apt(-get)?|brew|dnf|yum|pacman|choco|winget|conda)\s+(i|install|add|uninstall|remove|rm|publish|update|upgrade)\b/, 'installs or removes packages'],
  [/\bdocker\s+(rm|rmi|stop|kill|run|system\s+prune|volume\s+rm|compose\s+down)\b/, 'changes containers'],
  [/\b(systemctl|service|launchctl|crontab)\b/, 'changes services or schedules'],
  [/\b(ssh|scp|rsync|sftp|ftp)\s/, 'connects to another machine'],
  [/\b(curl|wget)\b[^\n]*(-X\s*(POST|PUT|PATCH|DELETE)|--data|-d\s|-F\s|-T\s|-o\s|-O\b)/, 'sends data or downloads files'],
  [/(^|[^0-9&>])>{1,2}\s*(?!&|\/dev\/null)[\w./~$-]/, 'writes to a file'],
  [/\btee\s|\bsed\s+-i\b|\bperl\s+-p?i\b/, 'edits files in place'],
  // Python and Node code run on the machine.
  [/\bos\.(remove|unlink|rmdir|removedirs|rename|replace|chmod|chown|kill|system|popen|exec\w*)\s*\(|\bshutil\.(rmtree|move|copy\w*)\s*\(|\.unlink\s*\(|\.rmdir\s*\(|\.write_(text|bytes)\s*\(/, 'changes files or runs programs (Python)'],
  [/\bsubprocess\.|\bpty\.spawn|\bos\.fork\b/, 'starts other programs'],
  [/\bopen\s*\([^)]*,\s*['"][^'"]*[wax+][^'"]*['"]/, 'writes a file (Python)'],
  [/\brequests\.(post|put|patch|delete)\s*\(|\burllib\.request\.urlopen\s*\([^)]*data=|\bsocket\.socket\s*\(/, 'sends data over the network'],
  [/\bfs\.(promises\.)?(unlink|rm|rmdir|rename|writeFile|appendFile|copyFile|chmod|chown)\w*\s*\(|\bchild_process\b|\bexecSync\s*\(|\bspawn\s*\(/, 'changes files or runs programs (Node)'],
];

/** → { level: 'safe' | 'risky' | 'critical', reasons } for a shell command or a script. */
export function commandRisk(code) {
  const text = String(code || '');
  const critical = CRITICAL.filter(([re]) => re.test(text)).map(([, why]) => why);
  if (critical.length) return { level: 'critical', reasons: critical };
  const risky = [...new Set(RISKY.filter(([re]) => re.test(text)).map(([, why]) => why))];
  return { level: risky.length ? 'risky' : 'safe', reasons: risky };
}

/** Does this mode ask for a command of this risk? */
export const needsApproval = (mode, level) => level === 'critical' || mode === 'always' || (mode === 'risky' && level !== 'safe');

/**
 * Ask — or not — following the assistant's setting.
 * → { ok, asked, mode, risk }. When not asked, the caller says so in the result.
 */
export async function approveCommand({ roomId, assistant, title, detail, code, signal = null }) {
  const mode = approvalModeOf(assistant);
  const risk = commandRisk(code ?? detail);
  if (!needsApproval(mode, risk.level)) return { ok: true, asked: false, mode, risk };
  const why = risk.level === 'critical' ? `\n\n⚠ Always confirmed: ${risk.reasons.join('; ')}.`
    : mode === 'risky' && risk.reasons.length ? `\n\nAsked because it ${risk.reasons.join('; ')}.` : '';
  const ok = await requestApproval({ roomId, assistant, title, detail: `${detail}${why}`, signal });
  // Stopped while waiting: the turn ends here, recorded as interrupted.
  if (signal?.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' });
  return { ok, asked: true, mode, risk };
}

/** One line for a tool result: how this command got to run. */
export const approvalNote = (a) => (a.asked ? 'approved by the user' : `ran without asking (approval setting: ${a.mode === 'never' ? 'never ask' : 'only risky ones'}; judged ${a.risk.level})`);
