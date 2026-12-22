import { cookies, headers } from "next/headers";
import type { AuthUser, Reservation, Service, Settings } from "./types";
import type { Lang } from "./i18n";
import { getApiBaseUrl } from "./api-config";
import { isDemoMode } from "./demo-mode";
import {
  DEMO_SERVICES,
  DEMO_SETTINGS,
  DEMO_USERS,
  buildDemoReservations,
  demoPublicUser,
} from "./demo-data";

const API_URL = getApiBaseUrl();

const FALLBACK_SETTINGS: Settings = DEMO_SETTINGS;

/**
 * Data kontak pada database bisa kosong (mis. baris settings lama). Agar
 * footer, header, dan bagian Lokasi & Kontak tetap memakai sumber yang sama
 * dan tidak pernah menampilkan nilai kosong/"—", field yang kosong diisi dari
 * data kontak resmi yang sudah ada di DEMO_SETTINGS.
 */
function normalizePublicSettings(input: Partial<Settings> | null | undefined): Settings {
  const source = input ?? {};
  const text = (value: unknown, fallback: string) => {
    const trimmed = typeof value === "string" ? value.trim() : "";
    return trimmed || fallback;
  };
  const minute = (value: unknown, fallback: number) =>
    typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : fallback;
  return {
    ...DEMO_SETTINGS,
    ...source,
    spaName: text(source.spaName, DEMO_SETTINGS.spaName),
    address: text(source.address, DEMO_SETTINGS.address),
    phone: text(source.phone, DEMO_SETTINGS.phone),
    email: text(source.email, DEMO_SETTINGS.email),
    mapsUrl: text(source.mapsUrl, DEMO_SETTINGS.mapsUrl),
    openMinute: minute(source.openMinute, DEMO_SETTINGS.openMinute),
    closeMinute: minute(source.closeMinute, DEMO_SETTINGS.closeMinute),
    bufferMinutes: minute(source.bufferMinutes, DEMO_SETTINGS.bufferMinutes),
    cancellationCutoffHours:
      typeof source.cancellationCutoffHours === "number" && Number.isFinite(source.cancellationCutoffHours)
        ? source.cancellationCutoffHours
        : null,
  };
}

class ApiUnavailableError extends Error {
  constructor(message: string, cause?: unknown) {
    super(message, { cause });
    this.name = "ApiUnavailableError";
  }
}

// Keeps layouts from crashing when the API is unreachable. The value is
// intentionally conservative in production: without API_URL every request
// would hit localhost and fail with ECONNREFUSED.
let apiReachable = isDemoMode() || API_URL !== null || Boolean(process.env.DATABASE_URL?.trim());
let unavailableLogged = false;

export function isApiReachable() {
  return apiReachable;
}

async function resolveApiBaseUrl(): Promise<string | null> {
  if (API_URL) return API_URL;

  // API bawaan (route handler /api/[...path]) dipanggil lewat origin request
  // saat ini karena fetch di server component membutuhkan URL absolut.
  const store = await headers();
  const host = (store.get("x-forwarded-host") ?? store.get("host") ?? "").split(",")[0]?.trim();
  if (!host) return null;
  const proto =
    store.get("x-forwarded-proto")?.split(",")[0]?.trim() ||
    (/^(localhost|127\.)/i.test(host) ? "http" : "https");
  return `${proto}://${host}`;
}

function markUnavailable(error: unknown) {
  apiReachable = false;
  if (unavailableLogged) return;
  unavailableLogged = true;
  console.error(
    `[web] API tidak dapat dijangkau${API_URL ? ` di ${API_URL}` : " (API_URL belum diatur)"}. ` +
      "Halaman publik akan memakai data cadangan.",
    error,
  );
}

export async function getLang(): Promise<Lang> {
  const store = await cookies();
  return store.get("bps_lang")?.value === "en" ? "en" : "id";
}

async function serverFetch<T>(path: string, init?: RequestInit): Promise<T> {
  if (isDemoMode()) {
    const url = new URL(path, "http://demo.local");
    if (url.pathname === "/api/reservations/track") {
      const code = (url.searchParams.get("code") ?? "").trim().toUpperCase();
      const phone = (url.searchParams.get("phone") ?? "").replace(/\D/g, "");
      const reservation = buildDemoReservations().find(
        (row) => row.code.toUpperCase() === code && row.guestPhone.replace(/\D/g, "") === phone,
      );
      if (!reservation) throw new ApiUnavailableError("Reservasi demo tidak ditemukan.");
      return { reservation } as T;
    }
    throw new ApiUnavailableError("Server API tidak dipakai dalam mode demo.");
  }

  const baseUrl = await resolveApiBaseUrl();
  if (!baseUrl) {
    const error = new ApiUnavailableError("API_URL belum dikonfigurasi.");
    markUnavailable(error);
    throw error;
  }

  const cookieStore = await cookies();
  let response: Response;
  try {
    response = await fetch(`${baseUrl}${path}`, {
      ...init,
      headers: {
        ...(init?.body ? { "Content-Type": "application/json" } : {}),
        cookie: cookieStore.toString(),
        ...(init?.headers ?? {}),
      },
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
  } catch (error) {
    markUnavailable(error);
    throw new ApiUnavailableError(`Tidak dapat terhubung ke API pada ${path}`, error);
  }

  apiReachable = true;

  if (!response.ok) {
    throw new Error(`API ${response.status} pada ${path}`);
  }
  return (await response.json()) as T;
}

export async function getMe(): Promise<AuthUser | null> {
  if (isDemoMode()) {
    const store = await cookies();
    const raw = store.get("bps_demo_user")?.value;
    if (!raw) return null;
    const email = decodeURIComponent(raw);
    const user = DEMO_USERS.find((row) => row.email.toLowerCase() === email.toLowerCase());
    return user ? demoPublicUser(user) : null;
  }

  try {
    const data = await serverFetch<{ user: AuthUser | null }>("/api/auth/me");
    return data.user;
  } catch {
    return null;
  }
}

export async function getServices(): Promise<Service[]> {
  if (isDemoMode()) return DEMO_SERVICES.map((service) => ({ ...service }));

  try {
    const data = await serverFetch<{ services: Service[] }>("/api/services");
    return data.services;
  } catch {
    return [];
  }
}

export async function getPublicSettings(): Promise<Settings> {
  if (isDemoMode()) return normalizePublicSettings(DEMO_SETTINGS);

  try {
    const data = await serverFetch<{ settings: Partial<Settings> }>("/api/settings");
    return normalizePublicSettings(data.settings);
  } catch {
    return normalizePublicSettings(FALLBACK_SETTINGS);
  }
}

export async function getMyReservations(): Promise<Reservation[]> {
  if (isDemoMode()) {
    const store = await cookies();
    const raw = store.get("bps_demo_user")?.value;
    if (!raw) return [];
    const email = decodeURIComponent(raw);
    const user = DEMO_USERS.find((row) => row.email.toLowerCase() === email.toLowerCase());
    if (!user) return [];
    const phone = (user.phone ?? "").replace(/\D/g, "");
    return buildDemoReservations().filter(
      (row) => row.customerId === user.id || (!!phone && row.guestPhone.replace(/\D/g, "") === phone),
    );
  }

  try {
    const data = await serverFetch<{ reservations: Reservation[] }>("/api/my/reservations");
    return data.reservations;
  } catch {
    return [];
  }
}

export { serverFetch, API_URL };
