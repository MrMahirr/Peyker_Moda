import { createApiErrorFromPayload } from "./apiError";
import { API_BASE_URL } from "./config";
import {
  assertResponseOk,
  authFetch,
  normalizeCustomer,
  parseAuthSessionPayload,
  refreshSessionSingleFlight,
  safeParseJson,
  unwrapApiData,
  type AuthSessionResult,
} from "./http";
import type { StoreCustomer } from "./types";

export interface RegisterPayload {
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
  password: string;
  kvkkAcknowledged: true;
  marketingConsent?: boolean;
}

export interface ProfilePayload {
  firstName?: string;
  lastName?: string;
  phone?: string;
  email?: string;
  marketingConsent?: boolean;
}

export interface ChangePasswordPayload {
  currentPassword: string;
  newPassword: string;
}

export interface DeleteAccountPayload {
  confirmation: "HESABIMI SIL";
  password?: string;
}

export interface OkResponse {
  ok: true;
}

export const authService = {
  async login(email: string, password: string): Promise<AuthSessionResult> {
    const response = await authFetch(`${API_BASE_URL}/store/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
      includeAuthCsrf: true,
      skipAuthRefresh: true,
      cache: "no-store",
    });

    const raw = await safeParseJson(response);
    assertResponseOk(response, raw, "E-posta veya şifre hatalı.");

    const parsed = parseAuthSessionPayload(raw);
    if (!parsed) {
      throw createApiErrorFromPayload(
        502,
        raw,
        "Oturum yanıtı geçersiz. Lütfen tekrar deneyin.",
      );
    }

    return parsed;
  },

  async loginGoogle(idToken: string): Promise<AuthSessionResult> {
    const response = await authFetch(`${API_BASE_URL}/store/auth/google`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken }),
      includeAuthCsrf: true,
      skipAuthRefresh: true,
      cache: "no-store",
    });

    const raw = await safeParseJson(response);
    assertResponseOk(response, raw, "Google girişi başarısız.");

    const parsed = parseAuthSessionPayload(raw);
    if (!parsed) {
      throw createApiErrorFromPayload(
        502,
        raw,
        "Google oturum yanıtı geçersiz. Lütfen tekrar deneyin.",
      );
    }

    return parsed;
  },

  async register(userData: RegisterPayload): Promise<AuthSessionResult> {
    const trimmedPhone = userData.phone?.trim();
    const payload = {
      firstName: userData.firstName.trim(),
      lastName: userData.lastName.trim(),
      email: userData.email.trim(),
      password: userData.password,
      kvkkAcknowledged: true as const,
      ...(trimmedPhone ? { phone: trimmedPhone } : {}),
      ...(typeof userData.marketingConsent === "boolean"
        ? { marketingConsent: userData.marketingConsent }
        : {}),
    };

    const response = await authFetch(`${API_BASE_URL}/store/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      includeAuthCsrf: true,
      skipAuthRefresh: true,
      cache: "no-store",
    });

    const raw = await safeParseJson(response);
    assertResponseOk(response, raw, "Kayıt başarısız.");

    const parsed = parseAuthSessionPayload(raw);
    if (!parsed) {
      throw createApiErrorFromPayload(
        502,
        raw,
        "Kayıt yanıtı geçersiz. Lütfen tekrar deneyin.",
      );
    }

    return parsed;
  },

  async refreshSession(): Promise<AuthSessionResult | null> {
    return refreshSessionSingleFlight();
  },

  async logout(): Promise<OkResponse> {
    const response = await authFetch(`${API_BASE_URL}/store/auth/logout`, {
      method: "POST",
      includeAuthCsrf: true,
      skipAuthRefresh: true,
      cache: "no-store",
    });

    const raw = await safeParseJson(response);
    assertResponseOk(response, raw, "Çıkış yapılamadı.");
    return { ok: true };
  },

  async logoutAll(): Promise<OkResponse> {
    const response = await authFetch(`${API_BASE_URL}/store/auth/logout-all`, {
      method: "POST",
      includeAuthCsrf: true,
      cache: "no-store",
    });

    const raw = await safeParseJson(response);
    assertResponseOk(
      response,
      raw,
      "Tüm cihazlardan çıkış yapılırken bir hata oluştu.",
    );
    return { ok: true };
  },

  async forgotPassword(email: string): Promise<OkResponse> {
    const response = await authFetch(
      `${API_BASE_URL}/store/auth/password/forgot`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
        includeAuthCsrf: true,
        skipAuthRefresh: true,
        cache: "no-store",
      },
    );

    const raw = await safeParseJson(response);
    assertResponseOk(
      response,
      raw,
      "Şifre sıfırlama isteği gönderilemedi. Lütfen tekrar deneyin.",
    );
    return { ok: true };
  },

  async resetPassword(token: string, password: string): Promise<OkResponse> {
    const response = await authFetch(
      `${API_BASE_URL}/store/auth/password/reset`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
        includeAuthCsrf: true,
        skipAuthRefresh: true,
        cache: "no-store",
      },
    );

    const raw = await safeParseJson(response);
    assertResponseOk(
      response,
      raw,
      "Bağlantı geçersiz veya süresi dolmuş. Yeniden şifre sıfırlama isteyin.",
    );
    return { ok: true };
  },

  async verifyEmail(token: string): Promise<OkResponse> {
    const response = await authFetch(
      `${API_BASE_URL}/store/auth/email/verify`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
        includeAuthCsrf: true,
        skipAuthRefresh: true,
        cache: "no-store",
      },
    );

    const raw = await safeParseJson(response);
    assertResponseOk(
      response,
      raw,
      "Doğrulama bağlantısı geçersiz veya süresi dolmuş.",
    );
    return { ok: true };
  },

  async resendVerificationEmail(): Promise<OkResponse> {
    const response = await authFetch(
      `${API_BASE_URL}/store/auth/email/resend`,
      {
        method: "POST",
        includeAuthCsrf: true,
        cache: "no-store",
      },
    );

    const raw = await safeParseJson(response);
    assertResponseOk(
      response,
      raw,
      "Doğrulama e-postası gönderilemedi. Lütfen daha sonra tekrar deneyin.",
    );
    return { ok: true };
  },

  async getCurrentUser(): Promise<StoreCustomer | null> {
    if (typeof window === "undefined") return null;

    const response = await authFetch(`${API_BASE_URL}/store/auth/me`, {
      method: "GET",
      includeAuthCsrf: true,
      cache: "no-store",
    });

    if (response.status === 401) {
      return null;
    }

    const raw = await safeParseJson(response);
    assertResponseOk(response, raw, "Profil bilgileri alınamadı.");

    const data = unwrapApiData<Record<string, unknown>>(raw);
    if (!data || typeof data !== "object") {
      return null;
    }

    const rawCustomer =
      "customer" in data && data.customer && typeof data.customer === "object"
        ? data.customer
        : "user" in data && data.user && typeof data.user === "object"
          ? data.user
          : data;

    return normalizeCustomer(rawCustomer);
  },

  async updateProfile(profileData: ProfilePayload): Promise<StoreCustomer> {
    const response = await authFetch(`${API_BASE_URL}/store/auth/profile`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(profileData),
      includeAuthCsrf: true,
      cache: "no-store",
    });

    const raw = await safeParseJson(response);
    assertResponseOk(response, raw, "Profil güncellenemedi.");

    const data = unwrapApiData<Record<string, unknown>>(raw);
    const rawCustomer =
      data &&
      typeof data === "object" &&
      "customer" in data &&
      data.customer &&
      typeof data.customer === "object"
        ? data.customer
        : data &&
            typeof data === "object" &&
            "user" in data &&
            data.user &&
            typeof data.user === "object"
          ? data.user
          : data;

    return normalizeCustomer(rawCustomer);
  },

  async changePassword(payload: ChangePasswordPayload): Promise<OkResponse> {
    const response = await authFetch(`${API_BASE_URL}/store/profile/password`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      cache: "no-store",
    });

    const raw = await safeParseJson(response);
    assertResponseOk(response, raw, "Şifre güncellenemedi.");
    return { ok: true };
  },

  async deleteAccount(payload: DeleteAccountPayload): Promise<OkResponse> {
    const body = {
      confirmation: payload.confirmation,
      ...(payload.password ? { password: payload.password } : {}),
    };

    const response = await authFetch(`${API_BASE_URL}/store/profile`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
    });

    const raw = await safeParseJson(response);
    assertResponseOk(response, raw, "Hesap silinemedi.");
    return { ok: true };
  },
};
