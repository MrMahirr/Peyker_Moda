import { useEffect, useId, useRef, useCallback } from 'react';
import { Search, Loader2, X } from 'lucide-react';
import { useGlobalSearch } from './useGlobalSearch';
import { SearchResultList } from './SearchResultList';
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock';
import { isTopModal, pushModal, removeModal } from '../ui/modalStack';

interface MobileSearchOverlayProps {
  isOpen: boolean;
  onClose: () => void;
}

export const MobileSearchOverlay = ({ isOpen, onClose }: MobileSearchOverlayProps) => {
  const {
    query,
    results,
    loading,
    hasResults,
    handleQueryChange,
    handleNavigate,
    reset,
  } = useGlobalSearch();
  const inputRef = useRef<HTMLInputElement>(null);
  const modalId = useId();

  useBodyScrollLock(isOpen);

  const handleClose = useCallback(() => {
    reset();
    onClose();
  }, [onClose, reset]);

  useEffect(() => {
    if (!isOpen) return;
    pushModal(modalId);
    return () => {
      removeModal(modalId);
    };
  }, [isOpen, modalId]);

  useEffect(() => {
    if (!isOpen) return;

    const frame = requestAnimationFrame(() => {
      inputRef.current?.focus();
    });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && isTopModal(modalId)) {
        handleClose();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, handleClose, modalId]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 md:hidden flex flex-col"
      role="dialog"
      aria-modal="true"
      aria-label="Hızlı arama"
    >
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/50 backdrop-blur-sm motion-safe:animate-in motion-safe:fade-in motion-safe:duration-200"
        onClick={handleClose}
        aria-hidden="true"
      />

      {/* Top Slide-Down Panel */}
      <div className="relative w-full bg-surface border-b border-zinc-200 shadow-2xl motion-safe:animate-in motion-safe:slide-in-from-top motion-safe:duration-200">
        <div className="flex items-center gap-2 p-3 border-b border-zinc-100">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => handleQueryChange(e.target.value)}
              placeholder="Hızlı arama... (Min 2 karakter)"
              aria-label="Hızlı arama"
              className="w-full h-11 pl-10 pr-9 rounded-xl border border-zinc-200 bg-zinc-50 text-base font-semibold text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-zinc-200 focus:bg-white motion-safe:transition-all"
            />
            {loading && (
              <div className="absolute right-3 top-1/2 -translate-y-1/2">
                <Loader2 className="w-4 h-4 animate-spin text-zinc-400" />
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Aramayı kapat"
            className="h-10 w-10 shrink-0 inline-flex items-center justify-center rounded-xl text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="max-h-[70dvh] overflow-y-auto overscroll-contain">
          {query.trim().length < 2 ? (
            <div className="p-5 text-center text-sm text-zinc-500">
              Ürün, sipariş veya müşteri aramak için en az 2 karakter girin.
            </div>
          ) : loading ? (
            <div className="p-6 flex items-center justify-center gap-2 text-sm text-zinc-500">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Aranıyor...</span>
            </div>
          ) : (
            <SearchResultList
              results={results}
              hasResults={hasResults}
              onSelect={(path) => handleNavigate(path, onClose)}
            />
          )}
        </div>
      </div>
    </div>
  );
};
