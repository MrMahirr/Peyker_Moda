import { useEffect, useRef } from 'react';
import { Search, Loader2 } from 'lucide-react';
import { useGlobalSearch } from './useGlobalSearch';
import { SearchResultList } from './SearchResultList';

export const GlobalSearch = () => {
  const {
    query,
    results,
    loading,
    isOpen,
    hasResults,
    setIsOpen,
    handleQueryChange,
    handleNavigate,
  } = useGlobalSearch();
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [setIsOpen]);

  return (
    <div className="relative hidden md:block z-50" ref={dropdownRef}>
      <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
      <input
        type="text"
        value={query}
        onChange={(e) => handleQueryChange(e.target.value)}
        onFocus={() => {
          if (query.trim().length >= 2 && results !== null) {
            setIsOpen(true);
          }
        }}
        placeholder="Hızlı arama... (Min 2 karakter)"
        aria-label="Hızlı arama"
        className="h-10 w-56 lg:w-72 pl-10 pr-9 rounded-xl border border-zinc-200 bg-zinc-50 text-sm font-semibold text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-zinc-200 motion-safe:transition-all focus:bg-white shadow-sm"
      />
      {loading && (
        <div className="absolute right-3 top-1/2 -translate-y-1/2">
          <Loader2 className="w-4 h-4 animate-spin text-zinc-400" />
        </div>
      )}

      {/* Dropdown */}
      {isOpen && query.trim().length >= 2 && !loading && (
        <div className="absolute top-full left-0 mt-2 w-80 bg-white rounded-xl shadow-xl border border-zinc-200 overflow-hidden max-h-[400px] overflow-y-auto">
          <SearchResultList
            results={results}
            hasResults={hasResults}
            onSelect={(path) => handleNavigate(path)}
          />
        </div>
      )}
    </div>
  );
};
