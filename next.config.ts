import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  images: {
    qualities: [75, 90],
    // Imaginile optimizate rămân 30 de zile în cache (implicit erau 4 ore).
    minimumCacheTTL: 2592000,
  },
  // Fișierele din public/ (poze, logo) erau servite cu max-age=5: browserul le cerea din nou
  // la fiecare vizită. Le ținem 30 de zile; dacă o poză se schimbă, primește un nume nou.
  async headers() {
    const longCache = [{ key: "Cache-Control", value: "public, max-age=2592000, stale-while-revalidate=86400" }];
    return [
      { source: "/images/:path*", headers: longCache },
      { source: "/brand/:path*", headers: longCache },
    ];
  },
  // Tailwind 4 rulează direct prin Turbopack, fără PostCSS.
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // Același compilator Tailwind și pentru verificările făcute cu --webpack.
  webpack(config) {
    config.module.rules.push({
      test: /[\\/]app[\\/]globals\.css$/,
      use: ["@tailwindcss/turbopack"],
    });
    return config;
  },
};

export default nextConfig;
