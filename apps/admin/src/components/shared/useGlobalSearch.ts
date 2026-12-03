import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { dashboardService } from '@/features/dashboard/services/dashboard.service';

export interface GlobalSearchProduct {
  id: string;
  name: string;
  sku: string;
}

export interface GlobalSearchOrder {
  id: string;
  orderNumber: string;
  customer?: {
    firstName?: string;
    lastName?: string;
  } | null;
}

export interface GlobalSearchCustomer {
  id: string;
  firstName: string;
  lastName: string;
  phone?: string | null;
  email?: string | null;
}

export interface GlobalSearchResult {
  products: GlobalSearchProduct[];
  orders: GlobalSearchOrder[];
  customers: GlobalSearchCustomer[];
}

export function useGlobalSearch() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<GlobalSearchResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const navigate = useNavigate();

  const handleQueryChange = useCallback((value: string) => {
    setQuery(value);
    if (value.trim().length < 2) {
      setResults(null);
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const data = (await dashboardService.globalSearch(trimmed)) as GlobalSearchResult;
        if (!cancelled) {
          setResults(data);
          setIsOpen(true);
        }
      } catch (error) {
        console.error('Search failed', error);
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  const reset = useCallback(() => {
    setIsOpen(false);
    setQuery('');
    setResults(null);
    setLoading(false);
  }, []);

  const handleNavigate = useCallback(
    (path: string, onAfterNavigate?: () => void) => {
      navigate(path);
      reset();
      onAfterNavigate?.();
    },
    [navigate, reset],
  );

  const hasResults = Boolean(
    results &&
      (results.products.length > 0 ||
        results.orders.length > 0 ||
        results.customers.length > 0),
  );

  return {
    query,
    results,
    loading,
    isOpen,
    hasResults,
    setIsOpen,
    handleQueryChange,
    handleNavigate,
    reset,
  };
}
