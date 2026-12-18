/**
 * Search by keyboard on each tab (round 138 — "depending on which tab you are, the shortcut for search
 * should bring to search on this tab"; "also escape button to close search or go back from search").
 * The tab in front answers Ctrl/⌘+K with its own search; while that search is open, Esc closes it.
 */
import { useEffect } from 'react';
import { useIsFocused } from '@react-navigation/native';
import { onShortcut } from './shortcuts';

export function useSearchKeys(open, close, isOpen) {
  const focused = useIsFocused();
  useEffect(() => (focused && open ? onShortcut('search', open) : undefined), [focused, open]);
  useEffect(() => (focused && isOpen && close ? onShortcut('escape', close) : undefined), [focused, isOpen, close]);
}
