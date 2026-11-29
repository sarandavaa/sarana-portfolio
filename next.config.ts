import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async redirects() {
    return [
      // One canonical address: send www.sarandavaa.com/<anything> to the same
      // path on sarandavaa.com, permanently (308), so search engines index a
      // single copy of each page.
      {
        source: "/:path*",
        has: [{ type: "host", value: "www.sarandavaa.com" }],
        destination: "https://sarandavaa.com/:path*",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
