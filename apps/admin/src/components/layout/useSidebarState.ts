import { useState, useCallback } from 'react';
import { useMediaQuery } from '@/hooks/useMediaQuery';

const SIDEBAR_STORAGE_KEY = 'peyker-admin-sidebar-collapsed';
const DESKTOP_QUERY = '(min-width: 1024px)';

const getInitialCollapsed = (): boolean => {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
};

export function useSidebarState() {
  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  const [isCollapsed, setIsCollapsed] = useState<boolean>(getInitialCollapsed);
  const [isMobileOpen, setIsMobileOpen] = useState<boolean>(false);
  const [prevIsDesktop, setPrevIsDesktop] = useState<boolean>(isDesktop);

  if (isDesktop !== prevIsDesktop) {
    setPrevIsDesktop(isDesktop);
    if (isDesktop && isMobileOpen) {
      setIsMobileOpen(false);
    }
  }

  const toggle = useCallback(() => {
    const matchesDesktop =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia(DESKTOP_QUERY).matches
        : isDesktop;

    if (matchesDesktop) {
      setIsCollapsed((prev) => {
        const next = !prev;
        try {
          window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
        } catch {
          // Depolama yazma hatasını yoksay
        }
        return next;
      });
    } else {
      setIsMobileOpen((prev) => !prev);
    }
  }, [isDesktop]);

  const closeMobile = useCallback(() => {
    setIsMobileOpen(false);
  }, []);

  return {
    isCollapsed,
    isMobileOpen,
    toggle,
    closeMobile,
  };
}
