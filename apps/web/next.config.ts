import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // cacheComponents stays off: it keeps pages you leave alive in the background, so forms kept
  // their contents (even the password after logging out) and the map crashed on the second visit.
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
