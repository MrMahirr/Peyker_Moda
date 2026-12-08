export interface ApiErrorData {
  code?: string;
  currentTotal?: number;
  [key: string]: unknown;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly data?: ApiErrorData;

  constructor(params: {
    status: number;
    message: string;
    code?: string;
    data?: ApiErrorData;
  }) {
    super(params.message);
    this.name = "ApiError";
    this.status = params.status;
    this.code = params.code;
    this.data = params.data;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

export function getErrorMessage(
  error: unknown,
  fallback = "İşlem sırasında bir hata oluştu. Lütfen tekrar deneyin.",
): string {
  if (isApiError(error) && error.message) {
    return error.message;
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

export function extractApiErrorMessage(
  payload: unknown,
  fallback: string,
): string {
  if (!payload || typeof payload !== "object") {
    return fallback;
  }

  const record = payload as Record<string, unknown>;
  const nestedData =
    record.data && typeof record.data === "object"
      ? (record.data as Record<string, unknown>)
      : undefined;

  const rawMessage = record.message ?? nestedData?.message;

  if (Array.isArray(rawMessage)) {
    const firstValid = rawMessage.find(
      (item): item is string =>
        typeof item === "string" && item.trim().length > 0,
    );
    return firstValid ?? fallback;
  }

  if (typeof rawMessage === "string" && rawMessage.trim().length > 0) {
    return rawMessage.trim();
  }

  return fallback;
}

export function createApiErrorFromPayload(
  status: number,
  payload: unknown,
  fallback: string,
): ApiError {
  const message = extractApiErrorMessage(payload, fallback);

  const record =
    payload && typeof payload === "object"
      ? (payload as Record<string, unknown>)
      : undefined;
  const nestedData =
    record?.data && typeof record.data === "object"
      ? (record.data as Record<string, unknown>)
      : undefined;

  const code =
    typeof record?.code === "string"
      ? record.code
      : typeof nestedData?.code === "string"
        ? nestedData.code
        : undefined;

  const data: ApiErrorData | undefined = record
    ? {
        ...(nestedData ?? {}),
        ...record,
        ...(code ? { code } : {}),
      }
    : undefined;

  return new ApiError({
    status,
    message,
    code,
    data,
  });
}
