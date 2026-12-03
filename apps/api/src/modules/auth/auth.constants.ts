export const TOKEN_TYPE = {
  ACCESS: 'access',
  REFRESH: 'refresh',
} as const;

export type TokenType = (typeof TOKEN_TYPE)[keyof typeof TOKEN_TYPE];

export function isAccessTokenPayload(
  payload: { type?: unknown } | null | undefined,
): boolean {
  return payload?.type === TOKEN_TYPE.ACCESS;
}

export function isRefreshTokenPayload(
  payload: { type?: unknown } | null | undefined,
): boolean {
  return payload?.type === TOKEN_TYPE.REFRESH;
}

export function isLegacyUntypedRefreshTokenPayload(
  payload: { type?: unknown } | null | undefined,
): boolean {
  return payload != null && payload.type === undefined;
}
