import { FormEvent, RefObject } from "react";
import { Search, X } from "lucide-react";

import { Input } from "@/components/ui/input";

type SearchInputFormProps = {
  inputRef: RefObject<HTMLInputElement | null>;
  query: string;
  onQueryChange: (query: string) => void;
  onClear: () => void;
  onSubmit: (event: FormEvent) => void;
};

export function SearchInputForm({
  inputRef,
  query,
  onQueryChange,
  onClear,
  onSubmit,
}: SearchInputFormProps) {
  return (
    <form
      onSubmit={onSubmit}
      role="search"
      className="border-b border-stone-100 p-4"
    >
      <div className="relative">
        <label htmlFor="search-modal-input" className="sr-only">
          Ürün ara
        </label>
        <Search
          className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-stone-400"
          aria-hidden="true"
        />
        <Input
          id="search-modal-input"
          ref={inputRef}
          type="search"
          placeholder="Ürün ara..."
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          className="h-14 rounded-xl border-0 bg-stone-50 pl-12 pr-14 text-lg focus-visible:ring-amber-500"
        />
        {query && (
          <button
            type="button"
            onClick={onClear}
            className="absolute right-1.5 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg text-stone-500 transition-colors hover:text-stone-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            aria-label="Aramayı temizle"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        )}
      </div>
    </form>
  );
}
