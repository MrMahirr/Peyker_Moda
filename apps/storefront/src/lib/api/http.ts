import { createApiErrorFromPayload } from "./apiError";

export async function safeParseJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

export function unwrapApiData<T>(payload: unknown): T | undefined {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return payload as T | undefined;
  }

  const record = payload as Record<string, unknown>;
  if ("data" in record && record.data !== undefined) {
    return record.data as T;
  }

  return payload as T;
}

export function assertResponseOk(
  response: Response,
  payload: unknown,
  fallbackMessage: string,
): void {
  if (!response.ok) {
    throw createApiErrorFromPayload(response.status, payload, fallbackMessage);
  }
}

export async function parseJsonOrThrow<T>(
  response: Response,
  fallbackMessage: string,
): Promise<T> {
  const payload = await safeParseJson(response);
  assertResponseOk(response, payload, fallbackMessage);
  return payload as T;
}
