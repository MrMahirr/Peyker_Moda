"use client";

import { useRef } from "react";
import { motion } from "framer-motion";
import { ErrorState } from "@/components/shared/states";
import { EmptyFavoritesState } from "./favorites/EmptyFavoritesState";
import { FavoritesGrid } from "./favorites/FavoritesGrid";
import { FavoritesHeader } from "./favorites/FavoritesHeader";
import { FavoritesLoadingState } from "./favorites/FavoritesLoadingState";
import { useFavoriteActions } from "./favorites/hooks/useFavoriteActions";
import { useFavoriteItems } from "./favorites/hooks/useFavoriteItems";
import type { FavoriteItem } from "./favorites/types";

export default function FavoritesContent() {
  const favoritesHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const emptyHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const removeButtonRefs = useRef<Map<string, HTMLButtonElement>>(new Map());

  const { items, loading, error, refetch, removeLocalFavorite } =
    useFavoriteItems();
  const { addToCart, removeFavorite, confirmDialog } = useFavoriteActions({
    onRemoved: removeLocalFavorite,
  });

  const getRemoveButtonRef =
    (id: string) => (element: HTMLButtonElement | null) => {
      if (element) {
        removeButtonRefs.current.set(id, element);
      } else {
        removeButtonRefs.current.delete(id);
      }
    };

  const handleRemoveFavorite = (item: FavoriteItem) => {
    const currentIndex = items.findIndex((entry) => entry.id === item.id);
    const nextFocusItemId =
      items[currentIndex + 1]?.id ?? items[currentIndex - 1]?.id ?? null;

    void removeFavorite(item, {
      onAfterRemoveClose: () => {
        const nextButton = nextFocusItemId
          ? removeButtonRefs.current.get(nextFocusItemId)
          : null;
        if (nextButton) {
          nextButton.focus();
          return;
        }
        if (favoritesHeadingRef.current) {
          favoritesHeadingRef.current.focus();
          return;
        }
        emptyHeadingRef.current?.focus();
      },
    });
  };

  if (loading) return <FavoritesLoadingState />;

  if (error) {
    return (
      <ErrorState
        message="Favoriler yüklenirken bir hata oluştu."
        onRetry={() => void refetch()}
      />
    );
  }

  if (items.length === 0) {
    return (
      <>
        <EmptyFavoritesState headingRef={emptyHeadingRef} />
        {confirmDialog}
      </>
    );
  }

  return (
    <>
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <FavoritesHeader
          count={items.length}
          headingRef={favoritesHeadingRef}
        />
        <FavoritesGrid
          items={items}
          onAddToCart={addToCart}
          onRemove={handleRemoveFavorite}
          getRemoveButtonRef={getRemoveButtonRef}
        />
      </motion.div>
      {confirmDialog}
    </>
  );
}
