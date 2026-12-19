import Link from "next/link";
import type { Metadata } from "next";
import {
  ArrowRight,
  CalendarCheck,
  Check,
  Clock,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  Sparkles,
  UserRoundCheck,
  Users,
} from "lucide-react";
import { BaliCorner, BaliDivider, OrnamentBand } from "@/components/ornament";
import { getPublicSettings, getServices } from "@/lib/server";
import { durationLabel, rupiah, serviceDescription } from "@/lib/utils";
import { t } from "@/lib/i18n";

export const metadata: Metadata = {
  title: "Reservasi Online",
};

export default async function HomePage() {
  const [services, settings] = await Promise.all([getServices(), getPublicSettings()]);
  const featured = services.filter((s) => s.category === "SERVICE").slice(0, 6);
  const hhmm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, "0")}.${String(min % 60).padStart(2, "0")}`;

  const steps = [
    {
      title: t("Pilih treatment dan waktu"),
      body: t("Lihat harga, durasi, dan jumlah terapis pada tiap treatment."),
    },
    {
      title: t("Kirim permintaan"),
      body: t("Permintaan reservasi masuk sebagai Menunggu Konfirmasi — belum menjadi jadwal pasti."),
    },
    {
      title: t("Admin mengonfirmasi"),
      body: t("Admin menetapkan terapis dan tempat perawatan, lalu jadwal Anda dikonfirmasi."),
    },
  ];

  const highlights = [
    {
      icon: ShieldCheck,
      title: t("Tidak ada jadwal bentrok"),
      body: t(
        "Sistem memeriksa benturan jadwal terapis dan tempat perawatan, termasuk jeda antar perawatan, sebelum admin mengonfirmasi.",
      ),
    },
    {
      icon: Sparkles,
      title: t("Treatment dengan dua terapis"),
      body: t(
        "Four Hands dan treatment lain yang membutuhkan lebih dari satu terapis ditugaskan secara terpisah per terapis.",
      ),
    },
    {
      icon: Clock,
      title: t("Mengikuti jam operasional"),
      body: t("Reservasi dibatasi pada jam operasional {open}–{close} WITA dan durasi treatment yang dipilih.", {
        open: hhmm(settings.openMinute),
        close: hhmm(settings.closeMinute),
      }),
    },
  ];

  const facts = [
    { icon: Clock, label: t("Jam operasional"), value: `${hhmm(settings.openMinute)}–${hhmm(settings.closeMinute)} WITA` },
    { icon: UserRoundCheck, label: t("Konfirmasi"), value: t("Oleh admin") },
    { icon: ShieldCheck, label: t("Pembayaran"), value: t("Di lokasi") },
  ];

  return (
    <>
      {/* ============================ HERO ============================ */}
      <section className="relative overflow-hidden">
        <div className="bali-pattern pointer-events-none absolute inset-0 opacity-50" aria-hidden />
        <div
          className="pointer-events-none absolute -right-16 -top-16 hidden h-56 w-56 text-accent/25 lg:block"
          aria-hidden
        >
          <BaliCorner className="h-full w-full" />
        </div>

        <div className="relative mx-auto grid max-w-6xl gap-10 px-4 pb-14 pt-10 sm:px-6 sm:pt-14 lg:grid-cols-[1.08fr_0.92fr] lg:gap-14 lg:pb-20 lg:pt-20">
          <div className="relative z-10">
            <p className="flex items-center gap-2.5 text-[11px] font-semibold uppercase tracking-[0.22em] text-accent">
              <span className="h-px w-7 bg-accent" aria-hidden />
              Ubud · Gianyar · Bali
            </p>

            <h1 className="mt-5 max-w-xl text-balance font-serif text-[32px] leading-[1.12] text-fg sm:text-[44px] lg:text-[52px]">
              {t("Reservasi treatment & relaksasi di Bali Pondok Spa Ubud")}
            </h1>

            <p className="mt-5 max-w-lg text-[15px] leading-relaxed text-muted sm:text-base">
              {t(
                "Pilih treatment, tanggal, dan waktu yang Anda inginkan. Admin Bali Pondok Spa memeriksa ketersediaan terapis dan tempat perawatan, lalu mengonfirmasi jadwal Anda secara personal.",
              )}
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                href="/reservasi"
                className="inline-flex h-12 items-center gap-2 rounded-md bg-brand px-6 text-sm font-semibold text-white shadow-[0_16px_34px_-18px_rgba(107,66,38,0.95)] transition-colors hover:bg-brand-dark sm:h-14 sm:px-7 sm:text-[15px]"
              >
                <CalendarCheck className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden />
                {t("Buat Reservasi")}
              </Link>
              <Link
                href="/layanan"
                className="inline-flex h-12 items-center gap-2 rounded-md border border-line-strong bg-surface px-5 text-sm font-semibold text-fg transition-colors hover:border-brand/40 hover:text-brand sm:h-14 sm:px-6 sm:text-[15px]"
              >
                {t("Lihat layanan & harga")}
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            </div>

            <dl className="mt-9 grid max-w-lg grid-cols-1 gap-3 sm:grid-cols-3">
              {facts.map((item) => (
                <div key={item.label} className="rounded-lg border border-line bg-surface px-4 py-3">
                  <dt className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted">
                    <item.icon className="h-3.5 w-3.5 text-brand" aria-hidden />
                    {item.label}
                  </dt>
                  <dd className="mt-1 text-sm font-semibold text-fg">{item.value}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="relative">
            <div className="relative overflow-hidden rounded-lg border border-line bg-surface shadow-[0_24px_60px_-40px_rgba(43,29,20,0.6)]">
              <div className="bali-pattern border-b border-line bg-accent-soft/60 px-6 py-5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand">
                  {t("Cara reservasi")}
                </p>
                <p className="mt-1 font-serif text-xl text-fg">{t("Tiga langkah, tanpa akun")}</p>
              </div>
              <ol className="divide-y divide-line">
                {steps.map((step, index) => (
                  <li key={step.title} className="flex gap-4 px-6 py-4">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-accent/40 bg-accent-soft text-xs font-bold text-brand">
                      {index + 1}
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-fg">{step.title}</p>
                      <p className="mt-0.5 text-[13px] leading-relaxed text-muted">{step.body}</p>
                    </div>
                  </li>
                ))}
              </ol>
              <div className="flex items-center gap-2 border-t border-line bg-bg/70 px-6 py-3 text-[11px] leading-relaxed text-muted">
                <Check className="h-3.5 w-3.5 shrink-0 text-success" aria-hidden />
                {t("Penentuan terapis dilakukan admin setelah memeriksa ketersediaan.")}
              </div>
            </div>
          </div>
        </div>
      </section>

      <OrnamentBand />

      {/* ====================== LAYANAN UNGGULAN ====================== */}
      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:py-16">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-accent">
              {t("Menu perawatan")}
            </p>
            <h2 className="mt-1.5 text-[28px] text-fg sm:text-[32px]">{t("Layanan unggulan")}</h2>
          </div>
          <Link
            href="/layanan"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:underline"
          >
            {t("Semua layanan & paket")} <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {featured.length === 0 ? (
          <p className="mt-8 rounded-md border border-line bg-surface px-4 py-6 text-sm text-muted">
            {t("Belum ada layanan aktif. Admin dapat menambahkannya dari dashboard.")}
          </p>
        ) : (
          <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {featured.map((service) => (
              <Link
                key={service.id}
                href={`/reservasi?service=${service.id}`}
                className="group flex flex-col rounded-lg border border-line bg-surface p-5 transition-colors hover:border-brand/40"
              >
                <div className="flex items-start justify-between gap-3">
                  <h3 className="font-serif text-[17px] leading-snug text-fg transition-colors group-hover:text-brand">
                    {service.name}
                  </h3>
                  {service.requiredTherapists > 1 ? (
                    <span className="shrink-0 rounded border border-accent/30 bg-accent-soft px-1.5 py-0.5 text-[10px] font-semibold text-brand">
                      {`${service.requiredTherapists} ${t("terapis")}`}
                    </span>
                  ) : null}
                </div>
                <p className="mt-2 line-clamp-2 flex-1 text-[13px] leading-relaxed text-muted">
                  {serviceDescription(service)}
                </p>
                <div className="mt-4 flex items-center gap-4 border-t border-line pt-3 text-[11px] text-muted">
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-brand" aria-hidden />
                    {durationLabel(service.durationMinutes)}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Users className="h-3.5 w-3.5 text-brand" aria-hidden />
                    {`${service.requiredTherapists} ${t("terapis")}`}
                  </span>
                </div>
                <div className="mt-3 flex items-center justify-between gap-3">
                  <p className="tabular text-[15px] font-semibold text-fg">
                    {rupiah(service.price)}{" "}
                    <span className="text-[10px] font-normal text-muted">{t("per orang")}</span>
                  </p>
                  <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-brand">
                    {t("Pilih layanan")}
                    <ArrowRight
                      className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
                      aria-hidden
                    />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* ========================= TENTANG KAMI ========================= */}
      <section id="tentang" className="scroll-mt-24 border-y border-line bg-surface lg:scroll-mt-32">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 lg:grid-cols-2 lg:gap-14 lg:py-16">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-accent">
              {t("Tentang Kami")}
            </p>
            <h2 className="mt-1.5 text-[28px] text-fg sm:text-[32px]">{t("Tentang Bali Pondok Spa")}</h2>
            <p className="mt-4 max-w-lg text-sm leading-relaxed text-muted">
              {t(
                "Bali Pondok Spa Ubud menyediakan reservasi online untuk treatment dan relaksasi. Pilih layanan dari menu, tentukan tanggal dan waktu, lalu kirim permintaan reservasi langsung dari website.",
              )}
            </p>
            <p className="mt-3 max-w-lg text-sm leading-relaxed text-muted">
              {t(
                "Setiap treatment memperlihatkan durasi, jumlah terapis, dan harga per orang. Reservasi dikonfirmasi oleh admin setelah ketersediaan terapis dan tempat perawatan diperiksa.",
              )}
            </p>
            <BaliDivider className="my-7 max-w-sm" />
            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/layanan"
                className="inline-flex h-11 items-center gap-2 rounded-md border border-line-strong bg-bg px-5 text-sm font-semibold text-fg transition-colors hover:border-brand/40 hover:text-brand"
              >
                {t("Lihat layanan")} <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/lacak"
                className="inline-flex h-11 items-center gap-2 px-2 text-sm font-semibold text-brand hover:underline"
              >
                {t("Lacak reservasi Anda")} <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>

          <div className="grid gap-4">
            {highlights.map((item) => (
              <div key={item.title} className="flex gap-4 rounded-lg border border-line bg-bg/70 px-5 py-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-accent/30 bg-accent-soft">
                  <item.icon className="h-5 w-5 text-brand" aria-hidden />
                </span>
                <div>
                  <h3 className="font-sans text-[15px] font-semibold text-fg">{item.title}</h3>
                  <p className="mt-1 text-[13px] leading-relaxed text-muted">{item.body}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ======================= LOKASI & KONTAK ======================= */}
      <section id="lokasi" className="scroll-mt-24 lg:scroll-mt-32">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 lg:grid-cols-[0.95fr_1.05fr] lg:gap-14 lg:py-16">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-accent">{t("Kunjungan")}</p>
            <h2 className="mt-1.5 text-[28px] text-fg sm:text-[32px]">{t("Lokasi & Kontak")}</h2>
            <p className="mt-4 max-w-md text-sm leading-relaxed text-muted">
              {t(
                "Datang sekitar 10 menit sebelum jadwal agar Anda dapat beristirahat sejenak. Pembayaran dilakukan di lokasi setelah layanan, dan admin akan mencatatnya pada reservasi Anda.",
              )}
            </p>
            <BaliDivider className="my-6 max-w-sm" />
            <ul className="space-y-3.5 text-sm">
              <li className="flex gap-3">
                <Clock className="mt-0.5 h-4 w-4 shrink-0 text-brand" aria-hidden />
                <span>
                  <span className="font-medium text-fg">{t("Jam operasional")}</span>
                  <br />
                  <span className="text-muted">
                    {t("Setiap hari {open}–{close} WITA", {
                      open: hhmm(settings.openMinute),
                      close: hhmm(settings.closeMinute),
                    })}
                  </span>
                </span>
              </li>
              <li className="flex gap-3">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand" aria-hidden />
                <span>
                  <span className="font-medium text-fg">{t("Lokasi")}</span>
                  <br />
                  <span className="text-muted">{settings.address}</span>
                  {settings.mapsUrl ? (
                    <>
                      <br />
                      <a
                        href={settings.mapsUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[12px] font-semibold text-brand hover:underline"
                      >
                        {t("Buka di Google Maps")}
                      </a>
                    </>
                  ) : null}
                </span>
              </li>
              <li className="flex gap-3">
                <Phone className="mt-0.5 h-4 w-4 shrink-0 text-brand" aria-hidden />
                <span>
                  <span className="font-medium text-fg">{t("Kontak")}</span>
                  <br />
                  <a
                    href={`tel:${settings.phone.replace(/[^\d+]/g, "")}`}
                    className="text-muted hover:text-brand"
                  >
                    {settings.phone}
                  </a>
                </span>
              </li>
              <li className="flex gap-3">
                <Mail className="mt-0.5 h-4 w-4 shrink-0 text-brand" aria-hidden />
                <span>
                  <span className="font-medium text-fg">{t("Email")}</span>
                  <br />
                  <a href={`mailto:${settings.email}`} className="text-muted hover:text-brand">
                    {settings.email}
                  </a>
                </span>
              </li>
            </ul>
          </div>

          <div className="rounded-lg border border-line bg-surface p-6 sm:p-7">
            <h3 className="font-serif text-xl text-fg">{t("Perubahan & pembatalan")}</h3>
            <p className="mt-3 rounded-md border border-line bg-bg px-3 py-2.5 text-[12px] leading-relaxed text-muted">
              {t(
                "Untuk mengubah atau membatalkan reservasi, hubungi admin. Reservasi dikonfirmasi oleh admin sebelum jadwal.",
              )}
            </p>
            <ul className="mt-5 space-y-2.5 text-sm text-muted">
              <li className="flex gap-2">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden />
                {t("Permintaan reservasi tidak langsung dikonfirmasi.")}
              </li>
              <li className="flex gap-2">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden />
                {t("Admin menentukan terapis dan tempat perawatan sesuai ketersediaan.")}
              </li>
              <li className="flex gap-2">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden />
                {t("Anda dapat melacak status dengan kode reservasi dan nomor telepon.")}
              </li>
            </ul>
            <Link
              href="/lacak"
              className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:underline"
            >
              {t("Lacak reservasi Anda")} <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* =========================== CTA =========================== */}
      <section className="relative overflow-hidden bg-brand text-white">
        <div className="bali-pattern absolute inset-0 opacity-20" aria-hidden />
        <div className="relative mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-4 py-12 sm:px-6 md:flex-row md:items-center">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-accent">
              {t("Siap memulai?")}
            </p>
            <h2 className="mt-1.5 max-w-lg font-serif text-[26px] leading-snug text-white sm:text-[30px]">
              {t("Pilih waktu Anda, kami urus ketersediaan terapis dan tempat perawatan.")}
            </h2>
          </div>
          <Link
            href="/reservasi"
            className="inline-flex h-12 shrink-0 items-center gap-2 rounded-md bg-accent px-6 text-sm font-semibold text-fg transition-colors hover:bg-[#b3832f] sm:h-14 sm:px-7 sm:text-[15px]"
          >
            <CalendarCheck className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden />
            {t("Buat Reservasi")}
          </Link>
        </div>
      </section>
    </>
  );
}
