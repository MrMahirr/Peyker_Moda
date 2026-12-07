import { getAccessToken } from "@/lib/api/authStorage";

export const hasFavoriteAccess = (): boolean => Boolean(getAccessToken());
