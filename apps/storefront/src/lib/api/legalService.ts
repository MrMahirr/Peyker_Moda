import {
  isLegalSlug,
  type LegalCheckoutPreviewPayload,
  type LegalCheckoutPreviewResponse,
  type LegalDocument,
  type LegalSlug,
  type OrderContractResponse,
} from "@/lib/legal/types";
import { createApiErrorFromPayload } from "./apiError";
import {
  clearAuthStorage,
  getAccessToken,
  getAuthHeaders,
  redirectToLogin,
} from "./authStorage";
import { API_BASE_URL } from "./config";

const SERVER_FETCH_TIMEOUT_MS = 3000;

function unwrapEnvelope(raw: unknown): unknown {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return null;
  }
  const record = raw as Record<string, unknown>;
  return record.data !== undefined ? record.data : raw;
}

function isLegalDocumentShape(value: unknown): value is LegalDocument {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }
  const doc = value as Record<string, unknown>;
  return (
    typeof doc.slug === "string" &&
    isLegalSlug(doc.slug) &&
    typeof doc.title === "string" &&
    typeof doc.version === "string" &&
    Array.isArray(doc.sections) &&
    Array.isArray(doc.related)
  );
}

async function safeParseJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

export async function getLegalDocument(
  slug: LegalSlug,
): Promise<LegalDocument | null> {
  try {
    const response = await fetch(
      `${API_BASE_URL}/store/legal/${encodeURIComponent(slug)}`,
      {
        next: { revalidate: 300 },
        signal: AbortSignal.timeout(SERVER_FETCH_TIMEOUT_MS),
      },
    );

    if (!response.ok) {
      return null;
    }

    const raw = await safeParseJson(response);
    const payload = unwrapEnvelope(raw);
    return isLegalDocumentShape(payload) ? payload : null;
  } catch {
    return null;
  }
}

export async function fetchCheckoutLegalPreview(
  payload: LegalCheckoutPreviewPayload,
  signal?: AbortSignal,
): Promise<LegalCheckoutPreviewResponse> {
  const response = await fetch(`${API_BASE_URL}/store/legal/checkout-preview`, {
    method: "POST",
    headers: getAuthHeaders(true),
    body: JSON.stringify(payload),
    cache: "no-store",
    signal,
  });

  const raw = await safeParseJson(response);

  if (!response.ok) {
    throw createApiErrorFromPayload(
      response.status,
      raw,
      "Sözleşme önizlemesi alınamadı.",
    );
  }

  const data = unwrapEnvelope(raw) as Record<string, unknown> | null;
  const documents =
    data?.documents && typeof data.documents === "object"
      ? (data.documents as Record<string, unknown>)
      : null;

  if (
    !data ||
    typeof data.version !== "string" ||
    !data.version.trim() ||
    !documents ||
    !isLegalDocumentShape(documents.preInformation) ||
    !isLegalDocumentShape(documents.distanceSales)
  ) {
    throw createApiErrorFromPayload(
      502,
      raw,
      "Sözleşme önizleme yanıtı geçersiz.",
    );
  }

  return {
    version: data.version.trim(),
    documents: {
      preInformation: documents.preInformation,
      distanceSales: documents.distanceSales,
    },
  };
}

export async function getOrderContract(
  orderId: string,
): Promise<OrderContractResponse | null> {
  const token = getAccessToken();
  if (!token) {
    clearAuthStorage();
    redirectToLogin();
    return null;
  }

  const response = await fetch(
    `${API_BASE_URL}/store/orders/${encodeURIComponent(orderId)}/contract`,
    {
      method: "GET",
      headers: getAuthHeaders(),
      cache: "no-store",
    },
  );

  if (response.status === 401) {
    clearAuthStorage();
    redirectToLogin();
    return null;
  }

  const raw = await safeParseJson(response);

  if (!response.ok) {
    throw createApiErrorFromPayload(
      response.status,
      raw,
      "Sözleşme kaydı alınamadı.",
    );
  }

  const data = unwrapEnvelope(raw) as Record<string, unknown> | null;
  const documents =
    data?.documents && typeof data.documents === "object"
      ? (data.documents as Record<string, unknown>)
      : null;

  if (
    !data ||
    typeof data.orderNumber !== "string" ||
    typeof data.version !== "string" ||
    !documents ||
    !isLegalDocumentShape(documents.preInformation) ||
    !isLegalDocumentShape(documents.distanceSales)
  ) {
    throw createApiErrorFromPayload(
      404,
      raw,
      "Bu sipariş için sözleşme kaydı yok.",
    );
  }

  return {
    orderNumber: data.orderNumber,
    createdAt: typeof data.createdAt === "string" ? data.createdAt : "",
    version: data.version,
    acceptedAt: typeof data.acceptedAt === "string" ? data.acceptedAt : "",
    documents: {
      preInformation: documents.preInformation,
      distanceSales: documents.distanceSales,
    },
  };
}

export const legalService = {
  getLegalDocument,
  fetchCheckoutLegalPreview,
  getOrderContract,
};
