const LOCAL_API_URL = "http://127.0.0.1:4000";

function isLocalhostUrl(url: string) {
  return /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?(?:\/|$)/i.test(url);
}

/**
 * Base URL of the Express API when it runs as a separate service.
 *
 * - `API_URL` can point to an external API (Railway/Render/VPS).
 * - When `API_URL` is empty, production uses the built-in API route in
 *   `src/app/api/[...path]` on the same origin (Vercel + Neon/Supabase).
 * - During local development it falls back to the API started by `npm run dev`.
 * - A localhost value is ignored in production: inside Vercel it would point
 *   back to the deployment itself and always fail with ECONNREFUSED.
 */
export function getApiBaseUrl(): string | null {
  const configured = process.env.API_URL?.trim();
  if (configured) {
    if (process.env.NODE_ENV === "production" && isLocalhostUrl(configured)) {
      warnMissingApiUrl();
      return null;
    }
    return configured.replace(/\/+$/, "");
  }

  if (process.env.NODE_ENV !== "production") {
    return LOCAL_API_URL;
  }

  warnMissingApiUrl();
  return null;
}

export function isApiConfigured() {
  return getApiBaseUrl() !== null;
}

let warned = false;

function warnMissingApiUrl() {
  if (warned) return;
  warned = true;
  // Tanpa API_URL, production memakai API bawaan di origin yang sama bila
  // DATABASE_URL ada; jika tidak ada keduanya, aplikasi memakai mode demo.
  console.info(
    "[web] API_URL tidak diatur — memakai API bawaan di origin yang sama (bila DATABASE_URL tersedia) atau mode demo.",
  );
}
