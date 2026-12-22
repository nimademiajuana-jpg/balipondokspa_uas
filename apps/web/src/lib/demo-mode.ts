/**
 * Mode demo aktif ketika aplikasi tidak memiliki API maupun database.
 * Nilainya di-inline saat build oleh next.config.ts.
 */
export function isDemoMode() {
  return process.env.NEXT_PUBLIC_DEMO_MODE === "true";
}
