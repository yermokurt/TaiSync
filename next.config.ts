import withSerwistInit from "@serwist/next";
import type { NextConfig } from "next";

const withSerwist = withSerwistInit({
  swSrc: "app/sw.ts",
  swDest: "public/sw.js",
  disable: process.env.NODE_ENV === "development",
  // Dynamic authenticated pages are runtime-cached only after a user visits
  // them. These small, public bootstrap assets must be available immediately
  // so an offline navigation always has a safe fallback shell.
  additionalPrecacheEntries: [
    { url: "/offline", revision: null },
    { url: "/manifest.webmanifest", revision: null },
    { url: "/icon-192.png", revision: null },
    { url: "/icon-512.png", revision: null },
    { url: "/TaiSync_Logo.png", revision: null },
  ],
});

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "*.supabase.co" },
      { protocol: "https", hostname: "lh3.googleusercontent.com" },
    ],
  },
  // Allow leaflet to work with SSR
  transpilePackages: [],
  turbopack: {},
};

export default withSerwist(nextConfig);
