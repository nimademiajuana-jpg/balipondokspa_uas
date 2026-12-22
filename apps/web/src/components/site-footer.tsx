import Link from "next/link";
import Image from "next/image";
import { Clock, Mail, MapPin, Phone } from "lucide-react";
import { t } from "@/lib/i18n";
import { DEMO_SETTINGS } from "@/lib/demo-data";

type FooterSettings = {
  spaName: string;
  address: string;
  phone: string;
  email: string;
  mapsUrl: string;
  openMinute: number;
  closeMinute: number;
};

export function SiteFooter({ settings }: { settings: FooterSettings }) {
  const hhmm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, "0")}.${String(min % 60).padStart(2, "0")}`;
  // Sumber data sama dengan bagian Lokasi & Kontak di beranda. Nilai kosong
  // dari API/DB jatuh ke data kontak resmi yang sudah tersedia.
  const address = settings.address?.trim() || DEMO_SETTINGS.address;
  const phone = settings.phone?.trim() || DEMO_SETTINGS.phone;
  const email = settings.email?.trim() || DEMO_SETTINGS.email;
  const mapsUrl = settings.mapsUrl?.trim() || DEMO_SETTINGS.mapsUrl;
  const openMinute = Number.isFinite(settings.openMinute) ? settings.openMinute : DEMO_SETTINGS.openMinute;
  const closeMinute = Number.isFinite(settings.closeMinute) ? settings.closeMinute : DEMO_SETTINGS.closeMinute;
  const phoneHref = `tel:${phone.replace(/[^\d+]/g, "")}`;

  return (
    <footer className="mt-auto border-t border-line bg-surface">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:px-6 sm:grid-cols-2 lg:grid-cols-4">
        <div className="md:col-span-2">
          <div className="flex items-center gap-2.5">
            <Image
              src="/brand/bali-pondok-spa.png"
              alt="Bali Pondok Spa"
              width={768}
              height={153}
              className="h-12 w-auto"
            />
          </div>
          <p className="mt-3 max-w-sm text-sm leading-relaxed text-muted">
            {t("Sistem reservasi online dan manajemen operasional Bali Pondok Spa Ubud. Reservasi dikonfirmasi langsung oleh admin, dengan penentuan terapis dan tempat perawatan sesuai ketersediaan.")}
          </p>
        </div>

        <div>
          <h2 className="font-sans text-xs font-semibold uppercase tracking-[0.12em] text-muted">{t("Navigasi")}</h2>
          <ul className="mt-3 space-y-2 text-sm">
            <li><Link href="/beranda" className="text-fg hover:text-brand">{t("Beranda")}</Link></li>
            <li><Link href="/layanan" className="text-fg hover:text-brand">{t("Layanan & Paket")}</Link></li>
            <li><Link href="/reservasi" className="text-fg hover:text-brand">{t("Buat Reservasi")}</Link></li>
            <li><Link href="/lacak" className="text-fg hover:text-brand">{t("Lacak Reservasi")}</Link></li>
            <li><Link href="/akun" className="text-fg hover:text-brand">{t("Akun Saya")}</Link></li>
          </ul>
        </div>

        <div>
          <h2 className="font-sans text-xs font-semibold uppercase tracking-[0.12em] text-muted">{t("Kunjungan")}</h2>
          <ul className="mt-3 space-y-2.5 text-sm text-muted">
            <li className="flex gap-2">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand" aria-hidden />
              <span className="min-w-0">
                {address}
                {mapsUrl ? (
                  <>
                    <br />
                    <a href={mapsUrl} target="_blank" rel="noreferrer" className="font-semibold text-brand hover:underline">
                      {t("Lihat peta")}
                    </a>
                  </>
                ) : null}
              </span>
            </li>
            <li className="flex gap-2">
              <Clock className="mt-0.5 h-4 w-4 shrink-0 text-brand" aria-hidden />
              <span>{t("Setiap hari {open}–{close} WITA", { open: hhmm(openMinute), close: hhmm(closeMinute) })}</span>
            </li>
            <li className="flex gap-2">
              <Phone className="mt-0.5 h-4 w-4 shrink-0 text-brand" aria-hidden />
              <a href={phoneHref} className="min-w-0 break-words hover:text-brand">{phone}</a>
            </li>
            <li className="flex gap-2">
              <Mail className="mt-0.5 h-4 w-4 shrink-0 text-brand" aria-hidden />
              <a href={`mailto:${email}`} className="min-w-0 break-all hover:text-brand">{email}</a>
            </li>
          </ul>
        </div>
      </div>
      <div className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-4 text-[11px] text-muted sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-6">
          <div className="flex flex-col gap-1 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-3">
            <p>© {new Date().getFullYear()} Bali Pondok Spa Ubud. {t("Sistem reservasi internal.")}</p>
            <p className="sm:border-l sm:border-line sm:pl-3">{t("Dikembangkan oleh Tim ScaleUp")}</p>
          </div>
          <p>{t("Pembayaran dilakukan di lokasi · Perubahan atau pembatalan melalui admin")}</p>
        </div>
      </div>
    </footer>
  );
}
