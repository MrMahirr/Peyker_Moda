import type { NextConfig } from "next";

type RemotePatterns = NonNullable<
  NonNullable<NextConfig["images"]>["remotePatterns"]
>;

interface ImageHostPattern {
  protocol: "http" | "https";
  hostname: string;
  port?: string;
  pathname: string;
}

const PROD_IMAGE_HOST_PATTERNS: ImageHostPattern[] = [
  {
    protocol: "https",
    hostname: "peykermoda.com",
    pathname: "/media/**",
  },
  {
    protocol: "https",
    hostname: "www.peykermoda.com",
    pathname: "/media/**",
  },
  {
    protocol: "https",
    hostname: "staging.peykermoda.com",
    pathname: "/media/**",
  },
];

const DEV_IMAGE_HOST_PATTERNS: ImageHostPattern[] = [
  {
    protocol: "http",
    hostname: "localhost",
    port: "9000",
    pathname: "/**",
  },
  {
    protocol: "http",
    hostname: "127.0.0.1",
    port: "9000",
    pathname: "/**",
  },
];

const IMAGE_HOST_PATTERNS: ImageHostPattern[] =
  process.env.NODE_ENV !== "production"
    ? [...PROD_IMAGE_HOST_PATTERNS, ...DEV_IMAGE_HOST_PATTERNS]
    : PROD_IMAGE_HOST_PATTERNS;

export const REMOTE_IMAGE_PATTERNS: RemotePatterns = IMAGE_HOST_PATTERNS;

function matchesPathname(pathname: string, pattern: string): boolean {
  if (pattern.endsWith("/**")) {
    const prefix = pattern.slice(0, -2);
    return pathname.startsWith(prefix);
  }
  return pathname === pattern;
}

export function isOptimizableImageSrc(src: string): boolean {
  if (!src || src !== src.trim()) {
    return false;
  }

  if (src.startsWith("/") && !src.startsWith("//")) {
    return !src.includes("?");
  }

  if (src.startsWith("data:") || src.startsWith("blob:")) {
    return false;
  }

  let parsed: URL;
  try {
    parsed = new URL(src);
  } catch {
    return false;
  }

  return IMAGE_HOST_PATTERNS.some(
    (pattern) =>
      parsed.protocol === `${pattern.protocol}:` &&
      parsed.hostname === pattern.hostname &&
      parsed.port === (pattern.port ?? "") &&
      matchesPathname(parsed.pathname, pattern.pathname),
  );
}
