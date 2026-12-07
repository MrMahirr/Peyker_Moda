import {
  clearAuthSession,
  getAccessToken,
  getAuthHeaders,
  redirectToLogin,
} from "./authStorage";
import { API_BASE_URL } from "./config";
import { assertResponseOk, safeParseJson, unwrapApiData } from "./http";
import { AddressPayload, AddressResponse } from "./types";

function sanitizeAddressPayload(addressData: AddressPayload): AddressPayload {
  const payload: AddressPayload = {
    title: addressData.title.trim(),
    fullName: addressData.fullName.trim(),
    phone: addressData.phone.trim(),
    address: addressData.address.trim(),
    city: addressData.city.trim(),
    district: addressData.district.trim(),
  };

  if (typeof addressData.postalCode === "string") {
    payload.postalCode = addressData.postalCode.trim();
  }
  if (typeof addressData.isDefault === "boolean") {
    payload.isDefault = addressData.isDefault;
  }
  if (addressData.type === "home" || addressData.type === "work") {
    payload.type = addressData.type;
  }

  return payload;
}

function handleUnauthorized(response: Response): boolean {
  if (response.status === 401) {
    clearAuthSession();
    redirectToLogin();
    return true;
  }
  return false;
}

export const addressService = {
  async getAddresses(): Promise<AddressResponse[]> {
    const token = getAccessToken();
    if (!token) return [];

    const response = await fetch(`${API_BASE_URL}/store/addresses`, {
      headers: getAuthHeaders(),
      cache: "no-store",
    });

    if (handleUnauthorized(response)) {
      return [];
    }

    const raw = await safeParseJson(response);
    assertResponseOk(response, raw, "Adresler yüklenemedi.");

    const data = unwrapApiData<AddressResponse[]>(raw);
    return Array.isArray(data) ? data : [];
  },

  async addAddress(addressData: AddressPayload): Promise<AddressResponse> {
    const token = getAccessToken();
    if (!token) {
      throw new Error("Adres eklemek için giriş yapmanız gerekiyor.");
    }

    const response = await fetch(`${API_BASE_URL}/store/addresses`, {
      method: "POST",
      headers: getAuthHeaders(true),
      body: JSON.stringify(sanitizeAddressPayload(addressData)),
    });

    if (handleUnauthorized(response)) {
      throw new Error("Oturumunuz sona erdi. Lütfen tekrar giriş yapın.");
    }

    const raw = await safeParseJson(response);
    assertResponseOk(response, raw, "Adres eklenemedi.");

    return unwrapApiData<AddressResponse>(raw) as AddressResponse;
  },

  async updateAddress(
    id: string,
    addressData: AddressPayload,
  ): Promise<AddressResponse> {
    const token = getAccessToken();
    if (!token) {
      throw new Error("Adres güncellemek için giriş yapmanız gerekiyor.");
    }

    const response = await fetch(
      `${API_BASE_URL}/store/addresses/${encodeURIComponent(id)}`,
      {
        method: "PUT",
        headers: getAuthHeaders(true),
        body: JSON.stringify(sanitizeAddressPayload(addressData)),
      },
    );

    if (handleUnauthorized(response)) {
      throw new Error("Oturumunuz sona erdi. Lütfen tekrar giriş yapın.");
    }

    const raw = await safeParseJson(response);
    assertResponseOk(response, raw, "Adres güncellenemedi.");

    return unwrapApiData<AddressResponse>(raw) as AddressResponse;
  },

  async deleteAddress(id: string): Promise<boolean> {
    const token = getAccessToken();
    if (!token) {
      throw new Error("Adres silmek için giriş yapmanız gerekiyor.");
    }

    const response = await fetch(
      `${API_BASE_URL}/store/addresses/${encodeURIComponent(id)}`,
      {
        method: "DELETE",
        headers: getAuthHeaders(),
      },
    );

    if (handleUnauthorized(response)) {
      throw new Error("Oturumunuz sona erdi. Lütfen tekrar giriş yapın.");
    }

    const raw = await safeParseJson(response);
    assertResponseOk(response, raw, "Adres silinemedi.");

    return true;
  },

  async setDefaultAddress(id: string): Promise<boolean> {
    const token = getAccessToken();
    if (!token) {
      throw new Error(
        "Varsayılan adresi değiştirmek için giriş yapmanız gerekiyor.",
      );
    }

    const response = await fetch(
      `${API_BASE_URL}/store/addresses/${encodeURIComponent(id)}/default`,
      {
        method: "PATCH",
        headers: getAuthHeaders(),
      },
    );

    if (handleUnauthorized(response)) {
      throw new Error("Oturumunuz sona erdi. Lütfen tekrar giriş yapın.");
    }

    const raw = await safeParseJson(response);
    assertResponseOk(response, raw, "Varsayılan adres güncellenemedi.");

    return true;
  },
};
