import { useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react';
import {
  activeCount, applyFilters, buildFacets, pruneFilters, toggleValue, RANGE,
} from './filters';
import { rangeLabel } from '../../components/ui/DateRangeCalendar';

/**
 * Filter state for the notebook list.
 *
 * `facets` is what the sheet shows: a facet needs two options to be a choice,
 * but one the user already has active stays visible so it can be switched off.
 */
export function useNotebookFilters(artifacts, { theme, tr, assistants, rooms }) {
  const [raw, setRaw] = useState({});

  const allFacets = useMemo(
    () => buildFacets(artifacts, { theme, tr, assistants, rooms }),
    [artifacts, theme, tr, assistants, rooms],
  );

  const filters = useMemo(() => pruneFilters(raw, allFacets), [raw, allFacets]);

  // Keep the stored state pruned too, or a pruned value would silently come
  // back the next time an artifact of that kind is created.
  useEffect(() => {
    if (filters !== raw) setRaw(filters);
  }, [filters, raw]);

  const facets = useMemo(
    // 'When' always stays when there are entries: it carries the date picker.
    () => allFacets.filter(f => f.options.length > 1 || filters[f.id]?.length || (f.id === 'when' && f.options.length > 0)),
    [allFacets, filters],
  );

  const chips = useMemo(() => [...(filters[RANGE]?.length ? [{
    key: RANGE, facet: RANGE, value: RANGE, label: rangeLabel(filters[RANGE]), icon: 'calendar',
  }] : []), ...allFacets.flatMap(f => (filters[f.id] || []).map((v) => {
    const o = f.options.find(x => x.value === v);
    return {
      key: `${f.id}:${v}`,
      facet: f.id,
      value: v,
      label: o?.label || v,
      icon: o?.icon,
      color: o?.color,
    };
  }))], [allFacets, filters]);

  const toggle = useCallback((facetId, value) => {
    setRaw((f) => {
      if (facetId === RANGE) { const n = { ...f }; delete n[RANGE]; return n; }
      return toggleValue(f, facetId, value);
    });
  }, []);
  const clear = useCallback(() => setRaw({}), []);
  // The chips and the sheet answer at once; filtering the list (and the
  // graph) follows a moment later, as a low-priority render — a tap on a
  // filter no longer waits for the whole list to be rebuilt.
  const applied = useDeferredValue(filters);
  const apply = useCallback(list => applyFilters(list, applied), [applied]);

  return {
    facets,
    filters,
    setFilters: setRaw,
    chips,
    count: activeCount(filters),
    toggle,
    clear,
    apply,
  };
}
