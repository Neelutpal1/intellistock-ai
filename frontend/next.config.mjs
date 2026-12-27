import { fileURLToPath } from "node:url";
const api = process.env.API_INTERNAL_URL || "http://127.0.0.1:8000";
/** @type {import('next').NextConfig} */
const config = {
  devIndicators: false,
  turbopack: { root: fileURLToPath(new URL(".", import.meta.url)) },
  async rewrites() {
    return [{ source: "/api/:path*", destination: api + "/:path*" }];
  }
};
export default config;

