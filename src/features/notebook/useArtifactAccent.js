/**
 * Accent for an artifact = the CURRENT colour of the assistant that made it.
 *
 * Resolved at render, never persisted. Recolouring an assistant in its editor
 * has to recolour its artifacts too — a colour stamped at creation time would
 * leave the notebook showing a palette the user already changed.
 *
 * The id IS persisted, so the lookup survives app restarts. A deleted
 * assistant falls back to the type colour rather than a dead hex.
 */
import { useSelector } from 'react-redux';
import { artifactKind } from './artifactKind';

export function useArtifactAccent(artifact, theme) {
  // Select the colour, not the assistant object: a rename or a prompt edit
  // would otherwise re-render every consumer of this hook.
  const liveColor = useSelector(st =>
    artifact?.assistantId
      ? st.assistants?.items?.find(a => a.id === artifact.assistantId)?.avatarColor ?? null
      : null
  );
  if (!artifact) return theme.colors.accent;
  return liveColor || artifactKind(artifact.type, theme).color || theme.colors.llm;
}
