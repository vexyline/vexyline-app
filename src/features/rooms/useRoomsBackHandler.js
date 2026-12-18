import { useCallback, useRef } from 'react';
import { BackHandler } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';

/**
 * Android back steps out of the screen's modes one at a time, innermost first:
 * selection, then search, then the entity scope. Only then does it leave.
 */
export function useRoomsBackHandler({ selectionStore, searching, closeSearch, inEntity, clearEntity }) {
  const latest = useRef(null);
  latest.current = { selectionStore, searching, closeSearch, inEntity, clearEntity };

  useFocusEffect(useCallback(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      const h = latest.current;
      if (h.selectionStore.isActive()) { h.selectionStore.clear(); return true; }
      if (h.searching) { h.closeSearch(); return true; }
      if (h.inEntity) { h.clearEntity(); return true; }
      return false;
    });
    return () => sub.remove();
  }, []));
}

export default useRoomsBackHandler;
