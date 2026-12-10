import type { NextConfig } from "next";
import withSerwistInit from "@serwist/next";

const withSerwist = withSerwistInit({
  swSrc: "app/sw.ts",
  swDest: "public/sw.js",
  // Serwist's webpack plugin is incompatible with Turbopack, which `next dev`
  // uses by default since Next 16. The service worker is only needed in
  // production builds, so disable it in dev to keep `npm run dev` working.
  disable: process.env.NODE_ENV !== "production",
});

const nextConfig: NextConfig = {
  // Acknowledge Turbopack explicitly so Next doesn't abort over the webpack
  // config key that @serwist/next injects (harmless in dev where it's disabled).
  turbopack: {},
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=(), payment=()" },
        ],
      },
    ];
  },
};

export default withSerwist(nextConfig);
