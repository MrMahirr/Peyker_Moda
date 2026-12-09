import type { NextConfig } from "next";
import { REMOTE_IMAGE_PATTERNS } from "./src/lib/site/imageHosts";

const isWindows = process.platform === "win32";

if (
  process.env.NODE_ENV === "production" &&
  !process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim()
) {
  console.warn(
    "\n⚠️  [UYARI] NEXT_PUBLIC_TURNSTILE_SITE_KEY tanımlı değil! " +
      "Production ortamında misafir ödeme ve sipariş takibi için Cloudflare Turnstile Site Key zorunludur.\n",
  );
}

const nextConfig: NextConfig = {
  /* config options here */
  reactCompiler: true,

  // Docker production build için standalone output
  // Minimal node_modules ile self-contained server.js oluşturur
  output: isWindows ? undefined : 'standalone',

  images: {
    remotePatterns: REMOTE_IMAGE_PATTERNS,
    formats: ["image/avif", "image/webp"],
    minimumCacheTTL: 60 * 60 * 24 * 7,
    dangerouslyAllowLocalIP: process.env.NODE_ENV !== "production",
  },
};

export default nextConfig;
