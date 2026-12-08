import type { NextConfig } from "next";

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
    unoptimized: true,
    remotePatterns: [
      {
        protocol: 'http',
        hostname: 'localhost',
        port: '9000',
      },
      {
        protocol: 'http',
        hostname: '127.0.0.1',
        port: '9000',
      }
    ],
  },
};

export default nextConfig;
