import { useCallback, useEffect, useState } from "react";
import { storeApi } from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthProvider";
import { useFavorites } from "@/lib/FavoritesContext";
import { FavoriteItem } from "../types";

export function useFavoriteItems() {
  const { status } = useAuth();
  const [items, setItems] = useState<FavoriteItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const { favorites: globalFavoriteIds } = useFavorites();

  const fetchFavorites = useCallback(async () => {
    if (status === "loading") {
      return;
    }

    if (status !== "authenticated") {
      setItems([]);
      setError(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const data = await storeApi.getFavorites();
      setItems(data);
    } catch (caughtError) {
      const normalizedError =
        caughtError instanceof Error
          ? caughtError
          : new Error("Favoriler yüklenemedi");
      setError(normalizedError);
      console.error("Failed to fetch favorites:", caughtError);
    } finally {
      setLoading(false);
    }
  }, [status]);

  useEffect(() => {
    let active = true;

    const run = async () => {
      await Promise.resolve();
      if (!active) return;
      await fetchFavorites();
    };

    void run();

    return () => {
      active = false;
    };
  }, [fetchFavorites]);

  const visibleItems =
    status === "authenticated"
      ? items.filter((item) => globalFavoriteIds.includes(String(item.id)))
      : [];

  const removeLocalFavorite = useCallback((id: string) => {
    setItems((currentItems) => currentItems.filter((item) => item.id !== id));
  }, []);

  return {
    items: visibleItems,
    loading: status === "loading" || loading,
    error,
    refetch: fetchFavorites,
    removeLocalFavorite,
  };
}
