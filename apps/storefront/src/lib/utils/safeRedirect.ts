const CONTROL_CHAR_REGEX = /[\u0000-\u001F\u007F]/;

function isSafePathCandidate(candidate: string): boolean {
  if (!candidate.startsWith("/")) return false;
  if (candidate.startsWith("//") || candidate.startsWith("/\\")) return false;
  if (candidate.includes("\\")) return false;
  if (CONTROL_CHAR_REGEX.test(candidate)) return false;

  const lower = candidate.toLowerCase();
  if (
    lower.includes("javascript:") ||
    lower.includes("data:") ||
    lower.includes("vbscript:")
  ) {
    return false;
  }

  return true;
}

export function getSafeRedirectPath(
  value: string | null | undefined,
  fallback = "/profil",
): string {
  if (!value) return fallback;

  const trimmed = value.trim();
  if (!trimmed || !isSafePathCandidate(trimmed)) {
    return fallback;
  }

  let current = trimmed;
  for (let i = 0; i < 3; i++) {
    let decoded: string;
    try {
      decoded = decodeURIComponent(current);
    } catch {
      return fallback;
    }

    if (!isSafePathCandidate(decoded)) {
      return fallback;
    }

    if (decoded === current) {
      break;
    }
    current = decoded;
  }

  try {
    const parsed = new URL(trimmed, "https://peykermoda.local");
    if (parsed.origin !== "https://peykermoda.local") {
      return fallback;
    }
  } catch {
    return fallback;
  }

  return trimmed;
}
