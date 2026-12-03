import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Docker: build với BUILD_STANDALONE=1 -> .next/standalone (image gọn).
  // pm2/`next start`: để trống, build thường.
  output: process.env.BUILD_STANDALONE === "1" ? "standalone" : undefined,
  async redirects() {
    return [{ source: "/videos/admin", destination: "/admin/videos", permanent: true }];
  },
};

export default nextConfig;
