import type * as React from "react";

interface FavoritesHeaderProps {
  count: number;
  headingRef?: React.Ref<HTMLHeadingElement>;
}

export function FavoritesHeader({ count, headingRef }: FavoritesHeaderProps) {
  return (
    <div className="flex justify-between items-center mb-6">
      <h2
        ref={headingRef}
        tabIndex={headingRef ? -1 : undefined}
        className="text-2xl font-serif font-bold text-stone-900 focus:outline-none"
      >
        Favorilerim ({count})
      </h2>
    </div>
  );
}
