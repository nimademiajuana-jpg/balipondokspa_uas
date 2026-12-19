import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, CalendarCheck, CheckCircle2, Clock, MapPin } from "lucide-react";
import { BaliDivider } from "@/components/ornament";
import { serverFetch, getPublicSettings } from "@/lib/server";
import type { Reservation } from "@/lib/types";
import { formatDateID, minutesToHHMM, rupiah } from "@/lib/utils";

export const metadata: Metadata = { title: "Reservasi Diterima" };

export default async function BookingSuccessPage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string; phone?: string }>;
}) {
  const params = await searchParams;
  const settings = await getPublicSettings();
  let reservation: Reservation | null = null;
  if (params.code && params.phone) {
    try {
      const data = await serverFetch<{ reservation: Reservation }>(
        `/api/reservations/track?code=${encodeURIComponent(params.code)}&phone=${encodeURIComponent(params.phone)}`,
      );
      reservation = data.reservation;
    } catch {
      reservation = null;
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 sm:py-16">
      <div className="flex items-start gap-4">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-success/25 bg-success-soft text-success">
          <CheckCircle2 className="h-6 w-6" />
        </span>
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-accent">Permintaan terkirim</p>
          <h1 className="mt-1 text-[30px] leading-tight text-fg sm:text-[36px]">Permintaan reservasi Anda sudah diterima</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Permintaan berhasil dikirim dan sedang menunggu konfirmasi admin. Admin akan memeriksa
            ketersediaan terapis dan tempat perawatan, lalu mengonfirmasi jadwal. Simpan kode reservasi di bawah
            untuk melacak status.
          </p>
        </div>
      </div>

      {params.code ? (
        <div className="mt-8 rounded-lg border border-line bg-surface">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-bg/60 px-5 py-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">Kode reservasi</p>
              <p className="mt-0.5 font-mono text-lg font-semibold tracking-wide text-fg">{params.code}</p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-warning/30 bg-warning-soft px-3 py-1 text-[11px] font-semibold text-[#6f5310]">
              <Clock className="h-3.5 w-3.5" /> Menunggu Konfirmasi
            </span>
          </div>

          {reservation ? (
            <div className="grid gap-4 px-5 py-5 text-sm sm:grid-cols-2">
              <div>
                <p className="text-[11px] uppercase tracking-wider text-muted">Treatment</p>
                <p className="mt-0.5 font-medium text-fg">{reservation.service.name}</p>
                <p className="mt-0.5 text-[12px] text-muted">{reservation.service.durationMinutes} menit · {reservation.guests} tamu</p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-wider text-muted">Jadwal</p>
                <p className="mt-0.5 font-medium text-fg">{formatDateID(reservation.date)}</p>
                <p className="mt-0.5 text-[12px] text-muted">{minutesToHHMM(reservation.startMinute)}–{minutesToHHMM(reservation.endMinute)} WITA</p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-wider text-muted">Atas nama</p>
                <p className="mt-0.5 font-medium text-fg">{reservation.guestName}</p>
                <p className="mt-0.5 text-[12px] text-muted">{reservation.guestPhone}</p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-wider text-muted">Estimasi pembayaran</p>
                <p className="mt-0.5 font-medium tabular text-fg">{rupiah(reservation.totalAmount)}</p>
                <p className="mt-0.5 text-[12px] text-muted">Dibayar di lokasi</p>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="mt-8 border-t border-line pt-6">
        <h2 className="font-serif text-xl text-fg">Langkah berikutnya</h2>
        <ol className="mt-4 space-y-4">
          {[
            ["Admin memeriksa ketersediaan", "Admin mencocokkan durasi treatment dengan jam kerja terapis dan tempat perawatan yang tersedia."],
            ["Terapis dan tempat perawatan ditetapkan", "Anda tidak memilih terapis; admin menugaskan sesuai kebutuhan treatment."],
            ["Status diperbarui", "Setelah dikonfirmasi admin, status berubah menjadi Terkonfirmasi dan dapat dilihat pada halaman lacak."],
          ].map(([title, body], i) => (
            <li key={title} className="flex gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-accent/40 bg-accent-soft text-[11px] font-bold text-brand">
                {i + 1}
              </span>
              <div>
                <p className="text-sm font-semibold text-fg">{title}</p>
                <p className="mt-0.5 text-[13px] leading-relaxed text-muted">{body}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>

      <BaliDivider className="my-8" />

      <div className="flex flex-wrap gap-3">
        <Link
          href={`/lacak?code=${encodeURIComponent(params.code ?? "")}&phone=${encodeURIComponent(params.phone ?? "")}`}
          className="inline-flex h-11 items-center gap-2 rounded-md bg-brand px-5 text-sm font-semibold text-white hover:bg-brand-dark"
        >
          Lacak status reservasi <ArrowRight className="h-4 w-4" />
        </Link>
        <Link
          href="/beranda"          className="inline-flex h-11 items-center gap-2 rounded-md border border-line bg-surface px-5 text-sm font-semibold text-fg hover:bg-bg"
        >
          Kembali ke beranda
        </Link>
      </div>

      <div className="mt-8 flex items-start gap-2 rounded-md border border-line bg-surface px-4 py-3 text-[12px] leading-relaxed text-muted">
        <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
        Datang sekitar 10 menit sebelum jadwal. Pembayaran dilakukan di lokasi dan dicatat oleh admin.
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 rounded-md border border-line bg-surface px-4 py-3 text-[12px] text-muted">
        <span className="font-semibold text-fg">Butuh bantuan?</span>
        <a href={`tel:${settings.phone.replace(/[^\d+]/g, "")}`} className="font-medium text-brand hover:underline">
          {settings.phone}
        </a>
        <a href={`mailto:${settings.email}`} className="font-medium text-brand hover:underline">
          {settings.email}
        </a>
      </div>
    </div>
  );
}
