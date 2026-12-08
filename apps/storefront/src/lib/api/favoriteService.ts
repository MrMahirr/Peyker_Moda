import { API_BASE_URL } from "./config";
import { authFetch, safeParseJson, unwrapApiData } from "./http";
import { FavoriteResponse } from "./types";

export const favoriteService = {
  async getFavorites(): Promise<FavoriteResponse[]> {
    try {
      const response = await authFetch(`${API_BASE_URL}/store/favorites`, {
        cache: "no-store",
      });
      if (!response.ok) {
        return [];
      }
      const raw = await safeParseJson(response);
      const data = unwrapApiData<FavoriteResponse[]>(raw);
      return Array.isArray(data) ? data : [];
    } catch (error) {
      console.error("Failed to fetch favorites:", error);
      return [];
    }
  },

  async addFavorite(productId: string): Promise<boolean> {
    try {
      const response = await authFetch(
        `${API_BASE_URL}/store/favorites/${encodeURIComponent(productId)}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
        },
      );
      return response.ok;
    } catch (error) {
      console.error("Failed to add favorite:", error);
      return false;
    }
  },

  async removeFavorite(productId: string): Promise<boolean> {
    try {
      const response = await authFetch(
        `${API_BASE_URL}/store/favorites/${encodeURIComponent(productId)}`,
        {
          method: "DELETE",
          headers: {
            "Content-Type": "application/json",
          },
        },
      );
      return response.ok;
    } catch (error) {
      console.error("Failed to remove favorite:", error);
      return false;
    }
  },
};
