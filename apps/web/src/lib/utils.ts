import { clsx, type ClassValue } from "clsx";
import { currentLang, locale, t } from "./i18n";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function rupiah(value: number | null | undefined) {
  return `Rp${Number(value ?? 0).toLocaleString(locale())}`;
}

/** Nominal angka tanpa awalan "Rp" — dipakai pada tabel admin. */
export function nominal(value: number | null | undefined) {
  return Number(value ?? 0).toLocaleString(locale());
}

export function minutesToHHMM(min: number) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function hhmmToMinutes(value: string) {
  const [h, m] = value.split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

export function durationLabel(minutes: number) {
  const english = currentLang() === "en";
  if (minutes < 60) return english ? `${minutes} min` : `${minutes} menit`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (english) return m === 0 ? `${h} hr` : `${h} hr ${m} min`;
  return m === 0 ? `${h} jam` : `${h} jam ${m} menit`;
}

export function formatDateID(dateStr: string) {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Intl.DateTimeFormat(locale(), {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

export function formatShortDateID(dateStr: string) {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Intl.DateTimeFormat(locale(), {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

export function formatDateTimeID(value: string | Date) {
  return new Intl.DateTimeFormat(locale(), {
    timeZone: "Asia/Makassar",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

export function todayISO() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Makassar",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function addDays(dateStr: string, days: number) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

export function monthStart(dateStr: string) {
  return `${dateStr.slice(0, 7)}-01`;
}

export function relativeDate(dateStr: string) {
  const today = todayISO();
  if (dateStr === today) return t("Hari ini");
  if (dateStr === addDays(today, 1)) return t("Besok");
  if (dateStr === addDays(today, -1)) return t("Kemarin");
  return formatShortDateID(dateStr);
}

export function slugToTitle(value: string) {
  return value
    .split(/[-_]/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function serviceDescription(service: { description: string; descriptionEn?: string }) {
  return currentLang() === "en" ? service.descriptionEn || service.description : service.description;
}

export function greeting() {
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Makassar",
      hour: "2-digit",
      hour12: false,
    }).format(new Date()),
  );
  if (hour < 11) return "Selamat pagi";
  if (hour < 15) return "Selamat siang";
  if (hour < 18) return "Selamat sore";
  return "Selamat malam";
}
