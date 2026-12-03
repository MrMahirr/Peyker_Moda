import { useCallback, useState } from 'react';

/**
 * Maintains a 1-based page number that always resets to 1 whenever `filterKey` changes.
 * Uses plain page state (no per-key memory) so returning to a previous filter never revives a stale page.
 */
export function usePaginatedFilters(filterKey: string) {
  const [page, setPageState] = useState(1);
  const [prevFilterKey, setPrevFilterKey] = useState(filterKey);

  if (prevFilterKey !== filterKey) {
    setPrevFilterKey(filterKey);
    if (page !== 1) {
      setPageState(1);
    }
  }

  const effectivePage = prevFilterKey !== filterKey ? 1 : page;

  const setPage = useCallback((nextPage: number) => {
    setPageState(Math.max(1, nextPage));
  }, []);

  const resetPage = useCallback(() => {
    setPageState(1);
  }, []);

  return {
    page: effectivePage,
    setPage,
    resetPage,
  };
}
