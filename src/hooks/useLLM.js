import { useCallback } from 'react';
import { useSelector } from 'react-redux';
import { withRole } from '../services/llm/registry';
import {
  stopRoom, clearHistory as clearRoomHistory, clearAllHistories as clearAll,
} from '../services/chat/assistantTurns';

/**
 * useLLM — the room's view of its assistant.
 *
 * Replies are no longer owned by this hook: services/chat/assistantTurns.js
 * runs each one as a job, so it survives leaving the room and can be
 * cancelled from the Notebook. What remains here is per-screen glue:
 *
 *   isGenerating   a chat job is running for this room (from the jobs slice,
 *                  so it is right even after reopening the room mid-reply)
 *   stop()         cancels that job; the partial text stays
 *   clearHistory() forgets the thread the model sees (not the messages)
 *   rewrite()      one-shot "improve my message" — not a turn, no snapshot
 */
export const clearAllHistories = clearAll;
export const clearHistoryFor = clearRoomHistory;

export function useLLM({ historyKey } = {}) {
  const roomId = historyKey || null;
  const isGenerating = useSelector(st => !!roomId && Object.values(st.jobs.byId).some(
    j => j.kind === 'chat' && j.roomId === roomId && j.status === 'running',
  ));

  const stop = useCallback(() => { if (roomId) stopRoom(roomId); }, [roomId]);
  const clearHistory = useCallback(() => { if (roomId) clearRoomHistory(roomId); }, [roomId]);

  /**
   * Rewrite `text` per `instruction`. Strict output contract because small
   * models add preambles.
   */
  const rewrite = useCallback(async (text, instruction) => {
    if (!text?.trim() || !instruction?.trim()) return null;
    try {
      const out = await withRole('intent', async (provider) => {
        const res = await provider.generate({
          messages: [
            {
              role: 'system',
              content: 'You rewrite the user\'s message according to their instruction. '
                + 'Output ONLY the rewritten message. No preamble, no quotes, no explanation.',
            },
            { role: 'user', content: `Instruction: ${instruction}\n\nMessage: ${text}` },
          ],
          temperature: 0.3,
          maxTokens: Math.max(128, Math.ceil(text.length / 2)),
        });
        return res.text;
      }, { extra: 'hosted' });
      const clean = (out || '').trim().replace(/^["'`]|["'`]$/g, '');
      if (!clean || clean.length > text.length * 5) return null;
      return clean;
    } catch {
      return null;
    }
  }, []);

  return { stop, abort: stop, clearHistory, rewrite, isGenerating };
}

export default useLLM;
