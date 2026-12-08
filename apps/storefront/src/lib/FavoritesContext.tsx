"use client";

import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import { storeApi } from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthProvider";

import {
  addFavoriteId,
  mapFavoritesToIds,
  removeFavoriteId,
} from "./favorites/favoriteIds";
import { favoriteMessages } from "./favorites/messages";
import { FavoritesContextValue } from "./favorites/types";

const FavoritesContext = createContext<FavoritesContextValue | undefined>(
  undefined,
);

export const FavoritesProvider = ({ children }: { children: ReactNode }) => {
  const { status, customer } = useAuth();
  const [favorites, setFavorites] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  const customerId = customer?.id ?? null;

  useEffect(() => {
    let active = true;

    const syncFavorites = async () => {
      if (status === "loading") {
        return;
      }

      if (status !== "authenticated" || !customerId) {
        await Promise.resolve();
        if (active) {
          setFavorites([]);
          setLoading(false);
        }
        return;
      }

      try {
        const favoriteProducts = await storeApi.getFavorites();
        if (active) {
          setFavorites(mapFavoritesToIds(favoriteProducts));
        }
      } catch (error) {
        console.error("Failed to fetch favorites:", error);
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    void syncFavorites();

    return () => {
      active = false;
    };
  }, [customerId, status]);

  const toggleFavorite = useCallback(
    async (id: string, name?: string) => {
      if (status !== "authenticated") {
        favoriteMessages.loginRequired();
        return;
      }

      const currentlyFavorite = favorites.includes(id);

      if (currentlyFavorite) {
        const success = await storeApi.removeFavorite(id);
        if (success) {
          setFavorites((currentFavorites) =>
            removeFavoriteId(currentFavorites, id),
          );
          favoriteMessages.removed(name);
          return;
        }

        favoriteMessages.removeFailed();
        return;
      }

      const success = await storeApi.addFavorite(id);
      if (success) {
        setFavorites((currentFavorites) => addFavoriteId(currentFavorites, id));
        favoriteMessages.added(name);
        return;
      }

      favoriteMessages.addFailed();
    },
    [favorites, status],
  );

  const isFavorite = useCallback(
    (id: string) => favorites.includes(String(id)),
    [favorites],
  );

  const effectiveFavorites = useMemo(
    () => (status === "authenticated" ? favorites : []),
    [favorites, status],
  );

  const effectiveLoading = status === "loading" ? true : loading;

  const value = useMemo<FavoritesContextValue>(
    () => ({
      favorites: effectiveFavorites,
      toggleFavorite,
      isFavorite,
      loading: effectiveLoading,
    }),
    [effectiveFavorites, effectiveLoading, isFavorite, toggleFavorite],
  );

  return (
    <FavoritesContext.Provider value={value}>
      {children}
    </FavoritesContext.Provider>
  );
};

export const useFavorites = () => {
  const context = useContext(FavoritesContext);
  if (!context)
    throw new Error("useFavorites must be used within FavoritesProvider");
  return context;
};
