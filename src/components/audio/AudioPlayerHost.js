/**
 * Mount ONCE, at the app root, inside the navigation container.
 *
 * Responsibilities, in order of importance:
 *   1. useAudioBridge — service events → redux. Above every early return: a
 *      host that unmounts when idle tears down the subscription and the next
 *      play() never reports status.
 *   2. PlayerOverlay — a Modal, so it must live outside any navigable screen.
 *
 * There is no floating bar any more: the docked player bar (on the main
 * screens and in rooms) is the one place audio shows. Pages without it
 * simply don't show the player; it keeps playing.
 */
import React from 'react';
import { useAudioBridge } from './useAudioBridge';
import { useExpanded } from '../../features/audio/usePlayerState';
import PlayerOverlay from './PlayerOverlay';

export function AudioPlayerHost() {
  useAudioBridge();
  const expanded = useExpanded();
  return <PlayerOverlay visible={!!expanded} />;
}

export default AudioPlayerHost;
