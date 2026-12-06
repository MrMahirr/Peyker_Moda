import { SITE_URL } from "@/lib/site/siteConfig";
import { API_BASE_URL } from "./config";
import type { CompanyInfoResponse } from "./types";

const COMPANY_FETCH_TIMEOUT_MS = 3000;

export const STORE_LEGAL_INFO_INCOMPLETE_CODE = "STORE_LEGAL_INFO_INCOMPLETE";
export const STORE_LEGAL_INFO_INCOMPLETE_MESSAGE =
  "Mağazamız şu anda sipariş kabul edemiyor. Lütfen daha sonra tekrar deneyin.";

export const DEFAULT_COMPANY_INFO: CompanyInfoResponse = {
  legalName: "",
  tradeName: "Peyker Moda",
  mersisNo: "",
  taxOffice: "",
  taxNumber: "",
  tradeRegistryNo: "",
  address: "",
  city: "",
  district: "",
  postalCode: "",
  phone: "",
  email: "",
  kepAddress: "",
  returnAddress: "",
  customerServiceHours: "Hafta içi 09:00–18:00",
  websiteUrl: SITE_URL,
  cargoCompany: "",
  returnShippingPolicy: "",
  isComplete: false,
  missingFields: [
    "legalName",
    "taxOffice",
    "taxNumber",
    "address",
    "city",
    "phone",
    "email",
    "cargoCompany",
    "returnShippingPolicy",
  ],
  legalVersion: "",
};

function toCleanString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value.trim() : fallback;
}

function normalizeCompanyInfo(raw: unknown): CompanyInfoResponse {
  if (!raw || typeof raw !== "object") {
    return { ...DEFAULT_COMPANY_INFO };
  }

  const record = raw as Record<string, unknown>;
  const payload =
    record.data && typeof record.data === "object"
      ? (record.data as Record<string, unknown>)
      : record;

  const missingFields = Array.isArray(payload.missingFields)
    ? payload.missingFields.filter(
        (item): item is string => typeof item === "string",
      )
    : DEFAULT_COMPANY_INFO.missingFields;

  return {
    legalName: toCleanString(payload.legalName),
    tradeName:
      toCleanString(payload.tradeName) || DEFAULT_COMPANY_INFO.tradeName,
    mersisNo: toCleanString(payload.mersisNo),
    taxOffice: toCleanString(payload.taxOffice),
    taxNumber: toCleanString(payload.taxNumber),
    tradeRegistryNo: toCleanString(payload.tradeRegistryNo),
    address: toCleanString(payload.address),
    city: toCleanString(payload.city),
    district: toCleanString(payload.district),
    postalCode: toCleanString(payload.postalCode),
    phone: toCleanString(payload.phone),
    email: toCleanString(payload.email),
    kepAddress: toCleanString(payload.kepAddress),
    returnAddress: toCleanString(payload.returnAddress),
    customerServiceHours:
      toCleanString(payload.customerServiceHours) ||
      DEFAULT_COMPANY_INFO.customerServiceHours,
    websiteUrl:
      toCleanString(payload.websiteUrl) || DEFAULT_COMPANY_INFO.websiteUrl,
    cargoCompany: toCleanString(payload.cargoCompany),
    returnShippingPolicy: toCleanString(payload.returnShippingPolicy),
    isComplete: Boolean(payload.isComplete),
    missingFields,
    legalVersion: toCleanString(payload.legalVersion),
  };
}

export async function getCompanyInfo(): Promise<CompanyInfoResponse> {
  try {
    const response = await fetch(`${API_BASE_URL}/store/company-info`, {
      next: { revalidate: 300 },
      signal: AbortSignal.timeout(COMPANY_FETCH_TIMEOUT_MS),
    });

    if (!response.ok) {
      return { ...DEFAULT_COMPANY_INFO };
    }

    const json: unknown = await response.json();
    return normalizeCompanyInfo(json);
  } catch {
    return { ...DEFAULT_COMPANY_INFO };
  }
}

export async function fetchCompanyInfoClient(): Promise<CompanyInfoResponse> {
  try {
    const response = await fetch(`${API_BASE_URL}/store/company-info`, {
      cache: "no-store",
      signal: AbortSignal.timeout(COMPANY_FETCH_TIMEOUT_MS),
    });

    if (!response.ok) {
      return { ...DEFAULT_COMPANY_INFO };
    }

    const json: unknown = await response.json();
    return normalizeCompanyInfo(json);
  } catch {
    return { ...DEFAULT_COMPANY_INFO };
  }
}

export const companyService = {
  getCompanyInfo,
  fetchCompanyInfoClient,
};
