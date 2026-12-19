import type { Metadata } from "next";
import { BookingForm } from "@/components/booking-form";
import { getMe, getPublicSettings, getServices } from "@/lib/server";

export const metadata: Metadata = { title: "Buat Reservasi" };

export default async function BookingPage({
  searchParams,
}: {
  searchParams: Promise<{ service?: string }>;
}) {
  const [services, settings, user, params] = await Promise.all([
    getServices(),
    getPublicSettings(),
    getMe(),
    searchParams,
  ]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
      <div className="max-w-2xl">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-accent">Reservasi online</p>
        <h1 className="mt-1 text-[32px] leading-tight text-fg sm:text-[38px]">Pilih waktu Anda</h1>
        <p className="mt-3 text-sm leading-relaxed text-muted">
          Isi data di bawah ini. Reservasi akan masuk sebagai <strong className="font-semibold text-fg">Menunggu Konfirmasi</strong>;
          admin memeriksa ketersediaan terapis dan tempat perawatan sebelum mengonfirmasi.
        </p>
      </div>

      <div className="mt-8">
        <BookingForm
          services={services}
          settings={settings}
          defaultServiceId={params.service}
          user={user}
        />
      </div>
    </div>
  );
}
