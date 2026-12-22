import type { NextConfig } from "next";
import { getApiBaseUrl } from "./src/lib/api-config";

const apiUrl = getApiBaseUrl();
// API bisa berupa service eksternal (API_URL) atau route handler bawaan di
// apps/web/src/app/api/[...path] yang membutuhkan DATABASE_URL.
const hasApi = apiUrl !== null || Boolean(process.env.DATABASE_URL?.trim());

const nextConfig: NextConfig = {
  env: {
    // Mode demo hanya aktif bila tidak ada API (API_URL) dan tidak ada database.
    NEXT_PUBLIC_DEMO_MODE: hasApi ? "false" : "true",
  },
  serverExternalPackages: ["@prisma/client", "pdfkit", "nodemailer"],
  webpack(config) {
    // Kode API di ../api memakai import ESM bergaya `.js` (TypeScript
    // moduleResolution "Bundler"). Arahkan ke file .ts saat di-bundle Next.
    config.resolve.extensionAlias = {
      ...(config.resolve.extensionAlias ?? {}),
      ".js": [".ts", ".tsx", ".js", ".jsx"],
      ".mjs": [".mts", ".mjs"],
      ".cjs": [".cts", ".cjs"],
    };
    return config;
  },
};

export default nextConfig;
