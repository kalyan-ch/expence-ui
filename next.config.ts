import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  // Pages moved into sections (Bills, Spending, Settings); old links and bookmarks still land.
  async redirects() {
    return [
      { source: "/recurring", destination: "/bills/recurring", permanent: false },
      { source: "/import", destination: "/spending/import", permanent: false },
      { source: "/categories", destination: "/settings/categories", permanent: false },
      { source: "/reports", destination: "/spending", permanent: false },
    ];
  },
};

export default nextConfig;
