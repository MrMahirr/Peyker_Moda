import { API_BASE_URL } from "./config";
import {
  assertResponseOk,
  authFetch,
  safeParseJson,
  unwrapApiData,
} from "./http";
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

export const addressService = {
  async getAddresses(): Promise<AddressResponse[]> {
    const response = await authFetch(`${API_BASE_URL}/store/addresses`, {
      cache: "no-store",
    });

    if (response.status === 401) {
      return [];
    }

    const raw = await safeParseJson(response);
    assertResponseOk(response, raw, "Adresler yüklenemedi.");

    const data = unwrapApiData<AddressResponse[]>(raw);
    return Array.isArray(data) ? data : [];
  },

  async addAddress(addressData: AddressPayload): Promise<AddressResponse> {
    const response = await authFetch(`${API_BASE_URL}/store/addresses`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(sanitizeAddressPayload(addressData)),
    });

    const raw = await safeParseJson(response);
    assertResponseOk(response, raw, "Adres eklenemedi.");

    return unwrapApiData<AddressResponse>(raw) as AddressResponse;
  },

  async updateAddress(
    id: string,
    addressData: AddressPayload,
  ): Promise<AddressResponse> {
    const response = await authFetch(
      `${API_BASE_URL}/store/addresses/${encodeURIComponent(id)}`,
      {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sanitizeAddressPayload(addressData)),
      },
    );

    const raw = await safeParseJson(response);
    assertResponseOk(response, raw, "Adres güncellenemedi.");

    return unwrapApiData<AddressResponse>(raw) as AddressResponse;
  },

  async deleteAddress(id: string): Promise<boolean> {
    const response = await authFetch(
      `${API_BASE_URL}/store/addresses/${encodeURIComponent(id)}`,
      {
        method: "DELETE",
      },
    );

    const raw = await safeParseJson(response);
    assertResponseOk(response, raw, "Adres silinemedi.");

    return true;
  },

  async setDefaultAddress(id: string): Promise<boolean> {
    const response = await authFetch(
      `${API_BASE_URL}/store/addresses/${encodeURIComponent(id)}/default`,
      {
        method: "PATCH",
      },
    );

    const raw = await safeParseJson(response);
    assertResponseOk(response, raw, "Varsayılan adres güncellenemedi.");

    return true;
  },
};
