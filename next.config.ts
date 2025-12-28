import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  allowedDevOrigins: [
    process.env.NEXT_PUBLIC_APP_BASE_URL || "http://localhost:3000",
    "https://thecate-mayme-unlingering.ngrok-free.dev",
    "http://thecate-mayme-unlingering.ngrok-free.dev",
  ],
  cacheComponents: true,
};

export default nextConfig;
