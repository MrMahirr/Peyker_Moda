import { extractApiErrorMessage } from "./apiError";
import {
  clearAuthSession,
  clearAuthStorage,
  getAccessToken,
  getStoredUser,
  redirectToLogin,
  setStoredUser,
} from "./authStorage";
import { API_BASE_URL } from "./config";
import { safeParseJson } from "./http";
import { StoreUser } from "./types";

type RegisterPayload = {
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
  password: string;
  kvkkAcknowledged: boolean;
  marketingConsent?: boolean;
};

type ProfilePayload = {
  firstName?: string;
  lastName?: string;
  phone?: string;
  email?: string;
  marketingConsent?: boolean;
};

export const authService = {
  async login(
    email: string,
    password: string,
  ): Promise<{ accessToken: string; user: StoreUser }> {
    const response = await fetch(`${API_BASE_URL}/store/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    const data = (await safeParseJson(response)) as {
      data?: { accessToken: string; user: StoreUser };
      accessToken?: string;
      user?: StoreUser;
    } | null;
    if (!response.ok) {
      throw new Error(extractApiErrorMessage(data, "Giriş başarısız."));
    }
    return (data?.data ?? data) as { accessToken: string; user: StoreUser };
  },

  async loginGoogle(
    idToken: string,
  ): Promise<{ accessToken: string; user: StoreUser }> {
    const response = await fetch(`${API_BASE_URL}/store/auth/google`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken }),
    });
    const data = (await safeParseJson(response)) as {
      data?: { accessToken: string; user: StoreUser };
      accessToken?: string;
      user?: StoreUser;
    } | null;
    if (!response.ok) {
      throw new Error(extractApiErrorMessage(data, "Google girişi başarısız."));
    }
    return (data?.data ?? data) as { accessToken: string; user: StoreUser };
  },

  async register(
    userData: RegisterPayload,
  ): Promise<{ success: boolean; message: string }> {
    const response = await fetch(`${API_BASE_URL}/store/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(userData),
    });
    const data = (await safeParseJson(response)) as {
      success?: boolean;
      message?: string;
    } | null;
    if (!response.ok) {
      throw new Error(extractApiErrorMessage(data, "Kayıt başarısız."));
    }
    return {
      success: Boolean(data?.success ?? true),
      message: data?.message ?? "Kayıt başarılı.",
    };
  },

  async logout(): Promise<void> {
    clearAuthStorage();
  },

  isLoggedIn(): boolean {
    return Boolean(getAccessToken());
  },

  getUser(): StoreUser | null {
    return getStoredUser();
  },

  async getCurrentUser(): Promise<StoreUser | null> {
    if (typeof window === "undefined") return null;
    const token = getAccessToken();
    if (!token) return null;

    const response = await fetch(`${API_BASE_URL}/store/auth/me`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
      cache: "no-store",
    });

    if (response.status === 401) {
      clearAuthSession();
      return null;
    }

    const data = (await safeParseJson(response)) as {
      data?: StoreUser;
      user?: StoreUser;
    } | null;
    if (!response.ok) {
      throw new Error(
        extractApiErrorMessage(data, "Profil bilgileri alınamadı."),
      );
    }

    const user = (data?.data || data?.user || data) as StoreUser;
    setStoredUser(user);
    return user;
  },

  async updateProfile(profileData: ProfilePayload): Promise<StoreUser> {
    const token = getAccessToken();
    if (!token) throw new Error("Oturum bulunamadı.");

    const response = await fetch(`${API_BASE_URL}/store/auth/profile`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(profileData),
    });

    if (response.status === 401) {
      clearAuthSession();
      redirectToLogin();
      throw new Error("Oturumunuz sona erdi. Lütfen tekrar giriş yapın.");
    }

    const data = (await safeParseJson(response)) as {
      data?: StoreUser;
      user?: StoreUser;
    } | null;
    if (!response.ok) {
      throw new Error(
        extractApiErrorMessage(data, "Profil güncellenemedi."),
      );
    }

    const user = (data?.data || data?.user || data) as StoreUser;
    setStoredUser(user);
    return user;
  },
};
