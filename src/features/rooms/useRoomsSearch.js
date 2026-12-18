import { useCallback, useState } from 'react';

export function useRoomsSearch() {
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');

  const open = useCallback(() => setSearching(true), []);
  const close = useCallback(() => { setSearching(false); setQuery(''); }, []);

  return { searching, query, setQuery, open, close };
}
