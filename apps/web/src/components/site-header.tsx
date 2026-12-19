"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { CalendarCheck, LayoutDashboard, LogOut, Menu, UserRound, X } from "lucide-react";
import { NotificationBell } from "@/components/notification-bell";
import { LanguageSwitcher } from "@/components/language-switcher";
import { apiFetch } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";
import type { AuthUser } from "@/lib/types";

const links = [
  { href: "/beranda", label: "Beranda" },
  { href: "/layanan", label: "Layanan" },
  // Menunjuk ke bagian pada halaman Beranda; hanya tampil mulai layar lg
  // agar bar menu tetap lega pada tablet.
  { href: "/beranda#tentang", label: "Tentang Kami" },
  { href: "/beranda#lokasi", label: "Lokasi & Kontak" },
  { href: "/lacak", label: "Lacak Reservasi" },
];

function isActiveLink(href: string, pathname: string) {
  if (href.includes("#")) return false;
  return href === "/beranda" ? pathname === "/beranda" : pathname.startsWith(href);
}

export function SiteHeader({ user, hours, email }: { user: AuthUser | null; hours: string; email: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);

  async function logout() {
    await apiFetch("/api/auth/logout", { method: "POST" });
    setOpen(false);
    router.push("/masuk");
    router.refresh();
  }

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-surface">
      <div className="hidden border-b border-line/70 bg-brand text-white/90 md:block">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-1.5 text-[11px] tracking-wide">
          <p className="flex items-center gap-2">
            <span>Ubud · Gianyar · Bali</span>
            {email ? (
              <>
                <span className="text-white/40" aria-hidden>·</span>
                <a href={`mailto:${email}`} className="hover:text-white">{email}</a>
              </>
            ) : null}
          </p>
          <div className="flex items-center gap-3">
            <p className="flex items-center gap-2">
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-accent" aria-hidden />
              {t("Buka setiap hari {open} WITA", { open: hours })}
            </p>
            <LanguageSwitcher variant="dark" />
          </div>
        </div>
      </div>

      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-6 px-4 sm:px-6">
        <Link href="/beranda" className="flex items-center" onClick={() => setOpen(false)} aria-label="Bali Pondok Spa - beranda">
          <Image
            src="/brand/bali-pondok-spa.png"
            alt="Bali Pondok Spa — Body Treatment Ubud"
            width={768}
            height={153}
            priority
            className="h-9 w-auto sm:h-10"
          />
        </Link>

        <nav className="hidden items-center gap-1 xl:flex" aria-label="Navigasi utama">
          {links.map((link) => {
            const active = isActiveLink(link.href, pathname);
            return (
              <Link
                key={link.href}
                href={link.href}
                className={cn(
                  "rounded-md px-3 py-2 text-sm font-medium transition-colors",
                  active ? "bg-accent-soft text-brand" : "text-muted hover:bg-bg hover:text-fg",
                )}
              >
                {t(link.label)}
              </Link>
            );
          })}
        </nav>

        <div className="hidden items-center gap-2 xl:flex">
          {user ? (
            <>
              <NotificationBell role={user.role} />
              {user.role === "ADMIN" ? (
                <Link
                  href="/admin"
                  className="inline-flex h-10 items-center gap-2 rounded-md border border-line px-3 text-sm font-semibold text-fg hover:bg-bg"
                >
                  <LayoutDashboard className="h-4 w-4" />
                  {t("Dashboard")}
                </Link>
              ) : null}
              <Link
                href="/akun"
                className="inline-flex h-10 items-center gap-2 rounded-md px-3 text-sm font-medium text-muted hover:bg-bg hover:text-fg"
              >
                <UserRound className="h-4 w-4" />
                {user.name.split(" ")[0]}
              </Link>
              <button
                type="button"
                onClick={logout}
                className="flex h-10 w-10 items-center justify-center rounded-md text-muted hover:bg-bg hover:text-danger"
                aria-label="Keluar"
                title="Keluar"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </>
          ) : (
            <Link
              href="/masuk"
              className="inline-flex h-10 items-center rounded-md px-3 text-sm font-medium text-muted hover:text-fg"
            >
              {t("Masuk")}
            </Link>
          )}
          <Link
            href="/reservasi"
            className="inline-flex h-10 items-center gap-2 rounded-md bg-brand px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-dark"
          >
            <CalendarCheck className="h-4 w-4" />
            {t("Buat Reservasi")}
          </Link>
        </div>

        <div className="flex items-center gap-1 xl:hidden">
          {user ? <NotificationBell role={user.role} /> : null}
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="flex h-11 w-11 items-center justify-center rounded-md border border-line text-fg"
            aria-label={open ? "Tutup menu" : "Buka menu"}
            aria-expanded={open}
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {open ? (
        <div className="border-t border-line bg-surface px-4 pb-5 pt-3 xl:hidden">
          <nav className="space-y-1" aria-label="Navigasi seluler">
            <div className="flex items-center justify-between px-3 pb-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">{t("Bahasa")}</span>
              <LanguageSwitcher />
            </div>
            {links.map((link) => {
              const active = isActiveLink(link.href, pathname);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => setOpen(false)}
                  className={cn(
                    "block rounded-md px-3 py-3 text-sm font-medium transition-colors",
                    active ? "bg-accent-soft text-brand" : "text-fg hover:bg-bg",
                  )}
                >
                  {t(link.label)}
                </Link>
              );
            })}
            {user ? (
              <>
                <Link
                  href="/akun"
                  onClick={() => setOpen(false)}
                  className="block rounded-md px-3 py-3 text-sm font-medium text-fg hover:bg-bg"
                >
                  {t("Akun & Riwayat")}
                </Link>
                {user.role === "ADMIN" ? (
                  <Link
                    href="/admin"
                    onClick={() => setOpen(false)}
                    className="block rounded-md px-3 py-3 text-sm font-medium text-fg hover:bg-bg"
                  >
                    {t("Dashboard Admin")}
                  </Link>
                ) : null}
                <button
                  type="button"
                  onClick={logout}
                  className="block w-full rounded-md px-3 py-3 text-left text-sm font-medium text-danger hover:bg-danger-soft/60"
                >
                  {t("Keluar")}
                </button>
              </>
            ) : (
              <Link
                href="/masuk"
                onClick={() => setOpen(false)}
                className="block rounded-md px-3 py-3 text-sm font-medium text-fg hover:bg-bg"
              >
                {t("Masuk")}
              </Link>
            )}
          </nav>
          <Link
            href="/reservasi"
            onClick={() => setOpen(false)}
            className="mt-3 flex h-11 items-center justify-center rounded-md bg-brand text-sm font-semibold text-white"
          >
            {t("Buat Reservasi")}
          </Link>
        </div>
      ) : null}
    </header>
  );
}
