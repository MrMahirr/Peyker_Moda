import { getAccessToken } from "@/lib/auth/tokenStore";

export const hasFavoriteAccess = (): boolean => Boolean(getAccessToken());
