"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import {
  BedDouble,
  CalendarDays,
  CalendarRange,
  ChartNoAxesColumn,
  CircleDollarSign,
  Flower2,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  Settings,
  UserRound,
  Users,
  X,
} from "lucide-react";
import { NotificationBell } from "@/components/notification-bell";
import { LanguageSwitcher } from "@/components/language-switcher";
import { apiFetch } from "@/lib/api-client";
import { isDemoMode } from "@/lib/demo-mode";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";
import type { AuthUser } from "@/lib/types";

const NAV_GROUPS = [
  {
    label: "Operasional",
    items: [
      { href: "/admin", label: "Dashboard", icon: LayoutDashboard, exact: true },
      { href: "/admin/kalender", label: "Kalender", icon: CalendarRange },
      { href: "/admin/reservasi", label: "Reservasi", icon: CalendarDays },
    ],
  },
  {
    label: "Master data",
    items: [
      { href: "/admin/terapis", label: "Terapis & Jadwal", icon: Users },
      { href: "/admin/layanan", label: "Layanan & Paket", icon: Flower2 },
      { href: "/admin/bed", label: "Tempat perawatan", icon: BedDouble },
      { href: "/admin/pelanggan", label: "Pelanggan", icon: UserRound },
    ],
  },
  {
    label: "Keuangan",
    items: [
      { href: "/admin/pembayaran", label: "Pembayaran", icon: CircleDollarSign },
      { href: "/admin/laporan", label: "Laporan", icon: ChartNoAxesColumn },
    ],
  },
  {
    label: "Sistem",
    items: [{ href: "/admin/pengaturan", label: "Pengaturan", icon: Settings }],
  },
];

const BOTTOM = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { href: "/admin/kalender", label: "Kalender", icon: CalendarRange },
  { href: "/admin/reservasi", label: "Reservasi", icon: CalendarDays },
  { href: "/admin/pelanggan", label: "Pelanggan", icon: UserRound },
];

export function AdminShell({ user, children }: { user: AuthUser; children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");

  function submitSearch(event: React.FormEvent) {
    event.preventDefault();
    const value = search.trim();
    if (!value) return;
    router.push(`/admin/reservasi?search=${encodeURIComponent(value)}`);
  }

  function isActive(href: string, exact?: boolean) {
    return exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
  }

  async function logout() {
    await apiFetch("/api/auth/logout", { method: "POST" });
    router.push("/masuk");
    router.refresh();
  }

  const sidebar = (
    <div className="flex h-full flex-col bg-brand text-white">
      <div className="border-b border-white/10 px-5 py-5">
        <Image
          src="/brand/bali-pondok-spa-light.png"
          alt="Bali Pondok Spa"
          width={768}
          height={153}
          className="h-9 w-auto"
        />
        <p className="mt-1.5 text-[9px] uppercase tracking-[0.18em] text-white/45">Sistem Reservasi</p>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label="Navigasi admin">
        {NAV_GROUPS.map((group) => (
          <div key={group.label} className="mb-4 last:mb-0">
            <p className="px-2 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/40">
              {t(group.label)}
            </p>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const active = isActive(item.href, item.exact);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={() => setOpen(false)}
                      className={cn(
                        "flex items-center gap-2.5 rounded-md border-l-[3px] px-3 py-2.5 text-[13px] font-medium transition-colors",
                        active
                          ? "border-accent bg-white/10 text-white"
                          : "border-transparent text-white/70 hover:bg-white/5 hover:text-white",
                      )}
                      aria-current={active ? "page" : undefined}
                    >
                      <item.icon className="h-4 w-4 shrink-0" />
                      {t(item.label)}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="border-t border-white/10 px-4 py-4">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white">
            <UserRound className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-white">{user.name}</p>
            <p className="text-[10px] text-white/50">{t("Admin / Pemilik")}</p>
          </div>
          <button
            type="button"
            onClick={logout}
            className="flex h-8 w-8 items-center justify-center rounded text-white/60 hover:bg-white/10 hover:text-white"
            aria-label="Keluar"
            title="Keluar"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
        <p className="mt-3 text-[10px] leading-relaxed text-white/35">
          {isDemoMode() ? "Mode demo · data browser" : "Mode lokal · PostgreSQL"}
        </p>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-bg">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 md:block">{sidebar}</aside>

      {open ? (
        <div className="fixed inset-0 z-50 md:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-[#2B1D14]/60"
            onClick={() => setOpen(false)}
            aria-label="Tutup menu"
          />
          <div className="absolute inset-y-0 left-0 w-72 shadow-2xl">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="absolute right-2 top-3 z-10 flex h-9 w-9 items-center justify-center rounded text-white/70 hover:bg-white/10"
              aria-label="Tutup navigasi"
            >
              <X className="h-5 w-5" />
            </button>
            {sidebar}
          </div>
        </div>
      ) : null}

      <div className="md:pl-64">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-surface/95 px-4 backdrop-blur md:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="flex h-10 w-10 items-center justify-center rounded-md border border-line text-fg md:hidden"
              aria-label="Buka menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <Link href="/admin" className="font-serif text-sm font-semibold text-fg md:hidden">
              Bali Pondok Spa
            </Link>
            <div className="hidden items-center gap-2 text-[11px] text-muted md:flex">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-success/20 bg-success-soft px-2 py-0.5 font-medium text-success">
                <span className="h-1.5 w-1.5 rounded-full bg-success" aria-hidden />
                {t("Operasional")}
              </span>
              <span>WITA · Ubud</span>
            </div>
          </div>
          <form onSubmit={submitSearch} className="mx-4 hidden max-w-sm flex-1 md:block">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama, telepon, atau kode reservasi…"
                aria-label="Cari reservasi"
                className="h-9 w-full rounded-md border border-line bg-bg/60 pl-8 pr-3 text-[12px] text-fg placeholder:text-muted/70 focus:border-accent focus:bg-surface focus:outline-none"
              />
            </div>
          </form>
          <div className="flex items-center gap-2 text-[11px] text-muted">
            <LanguageSwitcher />
            <NotificationBell role="ADMIN" />
            <span className="hidden rounded border border-line bg-bg px-2 py-0.5 sm:inline">{t("Data demo")}</span>
            <Link href="/beranda" className="hidden font-medium text-brand hover:underline sm:inline">
              {t("Lihat situs pelanggan")}
            </Link>
          </div>
        </header>

        <main className="mx-auto max-w-[1400px] px-4 pb-24 pt-6 sm:px-6 md:pb-10 lg:pt-8">{children}</main>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-line bg-surface md:hidden" aria-label="Navigasi cepat">
        {BOTTOM.map((item) => {
          const active = isActive(item.href, item.exact);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex min-h-14 flex-col items-center justify-center gap-1 text-[10px] font-medium",
                active ? "text-brand" : "text-muted",
              )}
            >
              <item.icon className={cn("h-5 w-5", active ? "text-accent" : "")} />
              {t(item.label)}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
