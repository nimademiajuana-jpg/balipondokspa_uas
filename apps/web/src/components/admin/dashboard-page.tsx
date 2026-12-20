"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  CalendarCheck2,
  CalendarRange,
  Clock,
  RefreshCw,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState, PageHeader } from "@/components/ui/feedback";
import { Badge, PaymentBadge, StatusBadge } from "@/components/ui/status-badge";
import { AdminCard, TableShell, Td, Th } from "@/components/admin/ui";
import { ReservationDetailModal } from "@/components/admin/reservation-detail";
import { apiFetch, errorMessage } from "@/lib/api-client";
import type { Reservation } from "@/lib/types";
import { formatDateID, minutesToHHMM, relativeDate, rupiah, todayISO } from "@/lib/utils";

type DashboardData = {
  today: string;
  nowMinute: number;
  settings: { openMinute: number; closeMinute: number; bufferMinutes: number; demoMode: boolean };
  counts: {
    today: number;
    requestReceived: number;
    paymentPending: number;
    paid: number;
    serviceComplete: number;
    pendingTotal: number;
    paymentPendingTotal: number;
  };
  beds: { id: string; name: string; area: string; current: { code: string; guestName: string; startMinute: number; endMinute: number; service: { name: string } } | null }[];
  bedUsage: { used: number; total: number; free: number };
  therapists: {
    id: string;
    name: string;
    schedule: { startMinute: number; endMinute: number } | null;
    timeOff: string | null;
    assignments: { id: string; code: string; guestName: string; startMinute: number; endMinute: number; service: { name: string } }[];
  }[];
  payments: { today: number; month: number; estimateToday: number; estimateMonth: number };
  week: { date: string; count: number; completed: number; pending: number }[];
  todayReservations: Reservation[];
  actionRequired: {
    pendingReservations: Reservation[];
    pendingPayments: Reservation[];
    paymentPendingTotal: number;
    paymentPendingValue: number;
  };
};

const TILE_TONE: Record<string, { dot: string; border: string }> = {
  brand: { dot: "bg-brand", border: "border-l-brand" },
  warning: { dot: "bg-warning", border: "border-l-warning" },
  info: { dot: "bg-[#3c536e]", border: "border-l-[#3c536e]" },
  success: { dot: "bg-success", border: "border-l-success" },
  danger: { dot: "bg-danger", border: "border-l-danger" },
};

function SummaryTile({
  href,
  label,
  value,
  hint,
  tone,
}: {
  href: string;
  label: string;
  value: React.ReactNode;
  hint: string;
  tone: keyof typeof TILE_TONE;
}) {
  const style = TILE_TONE[tone];
  return (
    <Link
      href={href}
      className={`group flex flex-col rounded-md border border-l-4 border-line bg-surface p-4 transition-colors hover:border-line-strong hover:bg-bg/40 ${style.border}`}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-[13px] font-semibold text-muted">{label}</p>
        <span className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${style.dot}`} aria-hidden="true" />
      </div>
      <p className="tabular mt-2.5 break-words font-serif text-[27px] font-bold leading-none text-fg">{value}</p>
      <p className="mt-2.5 text-[12px] leading-snug text-muted">{hint}</p>
      <p className="mt-3 text-[11px] font-semibold text-brand group-hover:underline">Buka halaman →</p>
    </Link>
  );
}

function timeRange(startMinute: number, endMinute: number) {
  return `${minutesToHHMM(startMinute)}–${minutesToHHMM(endMinute)} WITA`;
}

export function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Reservation | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await apiFetch<DashboardData>("/api/admin/dashboard"));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const today = todayISO();
  const todayReservations = data?.todayReservations ?? [];
  const pendingReservations = data?.actionRequired.pendingReservations ?? [];
  const pendingPayments = data?.actionRequired.pendingPayments ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={formatDateID(today)}
        title="Dashboard operasional"
        description="Kondisi spa hari ini: jadwal, reservasi yang perlu ditangani, dan pembayaran."
        actions={
          <div className="flex items-center gap-2">
            <Link
              href="/admin/kalender"
              className="inline-flex h-11 items-center gap-2 rounded-md border border-line bg-surface px-4 text-sm font-semibold text-fg hover:bg-bg"
            >
              <CalendarRange className="h-4 w-4" /> Buka kalender
            </Link>
            <Button variant="secondary" onClick={load} loading={loading}>
              <RefreshCw className="h-4 w-4" /> Muat ulang
            </Button>
          </div>
        }
      />

      {error ? <ErrorState message={error} onRetry={load} /> : null}

      {loading && !data ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => <div key={i} className="skeleton h-36 rounded-md" />)}
        </div>
      ) : data ? (
        <>
          {/* Ringkasan */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            <SummaryTile
              href={`/admin/kalender?date=${today}`}
              label="Reservasi hari ini"
              value={data.counts.today}
              hint={`${data.counts.requestReceived} menunggu konfirmasi · ${data.counts.paymentPending} belum dibayar`}
              tone="brand"
            />
            <SummaryTile
              href="/admin/reservasi"
              label="Perlu konfirmasi"
              value={data.counts.pendingTotal}
              hint="Reservasi yang belum disetujui admin, termasuk tanggal lain."
              tone="warning"
            />
            <SummaryTile
              href="/admin/pembayaran"
              label="Belum dibayar"
              value={data.actionRequired.paymentPendingTotal}
              hint={`${rupiah(data.actionRequired.paymentPendingValue)} pembayaran dari reservasi terkonfirmasi.`}
              tone="info"
            />
            <SummaryTile
              href="/admin/reservasi"
              label="Layanan selesai"
              value={data.counts.serviceComplete}
              hint={`Dari ${data.counts.today} reservasi yang dijadwalkan hari ini.`}
              tone="success"
            />
            <SummaryTile
              href="/admin/pembayaran"
              label="Pembayaran hari ini"
              value={rupiah(data.payments.today)}
              hint={`Bulan ini total ${rupiah(data.payments.month)}.`}
              tone="success"
            />
          </div>

          {/* Perlu tindakan admin */}
          <section className="space-y-3">
            <div>
              <h2 className="font-serif text-xl text-fg">Perlu tindakan admin</h2>
              <p className="mt-0.5 text-[12px] text-muted">
                Daftar reservasi dan pembayaran yang menunggu pemeriksaan Anda.
              </p>
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
              <AdminCard
                title={`Reservasi menunggu konfirmasi (${data.counts.pendingTotal})`}
                description="Tentukan terapis dan tempat perawatan agar jadwal pasti."
                action={
                  <Link href="/admin/reservasi" className="text-[12px] font-semibold text-brand hover:underline">
                    Lihat semua
                  </Link>
                }
                bodyClassName="px-0 py-0 sm:px-0"
              >
                {pendingReservations.length === 0 ? (
                  <div className="px-4 py-6 sm:px-5">
                    <p className="rounded-md border border-success/25 bg-success-soft/60 px-3 py-2.5 text-[12px] text-success">
                      Tidak ada reservasi yang menunggu konfirmasi.
                    </p>
                  </div>
                ) : (
                  <ul className="divide-y divide-line">
                    {pendingReservations.map((reservation) => (
                      <li key={reservation.id}>
                        <button
                          type="button"
                          onClick={() => setSelected(reservation)}
                          className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-accent-soft/20 sm:px-5"
                        >
                          <div className="min-w-0">
                            <p className="text-[12px] font-semibold text-warning">
                              {relativeDate(reservation.date)} · {minutesToHHMM(reservation.startMinute)} WITA
                            </p>
                            <p className="mt-0.5 truncate text-[13px] font-medium text-fg">{reservation.guestName}</p>
                            <p className="truncate text-[12px] text-muted">
                              {reservation.service.name} · {reservation.guests} tamu
                            </p>
                          </div>
                          <span className="shrink-0 rounded border border-brand/20 bg-brand/5 px-2.5 py-1 text-[11px] font-semibold text-brand">
                            Tinjau
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </AdminCard>

              <AdminCard
                title={`Pembayaran perlu diperiksa (${data.actionRequired.paymentPendingTotal})`}
                description={`Total ${rupiah(data.actionRequired.paymentPendingValue)} yang belum dibayar.`}
                action={
                  <Link href="/admin/pembayaran" className="text-[12px] font-semibold text-brand hover:underline">
                    Buka pembayaran
                  </Link>
                }
                bodyClassName="px-0 py-0 sm:px-0"
              >
                {pendingPayments.length === 0 ? (
                  <div className="px-4 py-6 sm:px-5">
                    <p className="rounded-md border border-success/25 bg-success-soft/60 px-3 py-2.5 text-[12px] text-success">
                      Semua pembayaran sudah dibayar.
                    </p>
                  </div>
                ) : (
                  <ul className="divide-y divide-line">
                    {pendingPayments.map((reservation) => (
                      <li key={reservation.id}>
                        <button
                          type="button"
                          onClick={() => setSelected(reservation)}
                          className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-accent-soft/20 sm:px-5"
                        >
                          <div className="min-w-0">
                            <p className="text-[12px] font-semibold text-[#3c536e]">
                              {relativeDate(reservation.date)} · {minutesToHHMM(reservation.startMinute)} WITA
                            </p>
                            <p className="mt-0.5 truncate text-[13px] font-medium text-fg">{reservation.guestName}</p>
                            <p className="truncate text-[12px] text-muted">{reservation.service.name}</p>
                          </div>
                          <div className="shrink-0 text-right">
                            <p className="tabular text-[13px] font-semibold text-fg">{rupiah(reservation.totalAmount)}</p>
                            <p className="mt-0.5 text-[11px] font-semibold text-brand">Periksa →</p>
                          </div>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </AdminCard>
            </div>
          </section>

          {/* Jadwal hari ini + tempat perawatan */}
          <div className="grid gap-4 xl:grid-cols-[1.7fr_1fr]">
            <AdminCard
              title={`Jadwal hari ini (${todayReservations.length})`}
              description={formatDateID(today)}
              action={
                <Link href={`/admin/kalender?date=${today}`} className="text-[12px] font-semibold text-brand hover:underline">
                  Buka kalender
                </Link>
              }
              bodyClassName="px-0 py-0 sm:px-0"
            >
              {todayReservations.length === 0 ? (
                <EmptyState
                  icon={CalendarCheck2}
                  title="Belum ada reservasi hari ini"
                  description="Jadwal yang masuk akan tampil di sini."
                />
              ) : (
                <TableShell tableClassName="min-w-[620px]">
                  <thead>
                    <tr>
                      <Th>Jam</Th>
                      <Th>Pelanggan</Th>
                      <Th>Layanan</Th>
                      <Th>Terapis &amp; tempat perawatan</Th>
                      <Th>Status Reservasi &amp; Pembayaran</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {todayReservations.map((reservation) => {
                      const ongoing =
                        ["CONFIRMED", "RESCHEDULED"].includes(reservation.status) &&
                        data.nowMinute >= reservation.startMinute &&
                        data.nowMinute < reservation.endMinute;
                      return (
                        <tr
                          key={reservation.id}
                          className="cursor-pointer hover:bg-accent-soft/20"
                          onClick={() => setSelected(reservation)}
                          tabIndex={0}
                          onKeyDown={(event) => { if (event.key === "Enter") setSelected(reservation); }}
                        >
                          <Td className="whitespace-nowrap">
                            <p className="tabular text-[12px] font-semibold text-fg">{timeRange(reservation.startMinute, reservation.endMinute)}</p>
                            {ongoing ? <p className="mt-0.5 text-[10px] font-semibold text-success">Sedang berlangsung</p> : null}
                          </Td>
                          <Td>
                            <p className="text-[12px] font-medium text-fg">{reservation.guestName}</p>
                            <p className="text-[11px] text-muted">{reservation.guests} tamu</p>
                          </Td>
                          <Td>
                            <p className="text-[12px] text-fg">{reservation.service.name}</p>
                            <p className="text-[11px] text-muted">{reservation.service.durationMinutes} menit</p>
                          </Td>
                          <Td>
                            <p className="text-[12px] text-fg">
                              {reservation.therapists.length
                                ? reservation.therapists.map((item) => item.therapist.name).join(", ")
                                : "Belum ada terapis"}
                            </p>
                            <p className="text-[11px] text-muted">{reservation.bed?.name ?? "Tempat perawatan belum diatur"}</p>
                          </Td>
                          <Td>
                            <div className="flex flex-col items-start gap-1">
                              <span className="text-[9px] font-semibold uppercase tracking-wider text-muted">Status Reservasi</span>
                              <StatusBadge status={reservation.status} />
                              <span className="mt-0.5 text-[9px] font-semibold uppercase tracking-wider text-muted">Status Pembayaran</span>
                              <PaymentBadge status={reservation.paymentStatus} />
                            </div>
                          </Td>
                        </tr>
                      );
                    })}
                  </tbody>
                </TableShell>
              )}
            </AdminCard>

            <AdminCard
              title="Informasi tempat perawatan"
              description={`Ringkasan ${data.bedUsage.total} tempat perawatan aktif`}
              action={<Link href="/admin/bed" className="text-[12px] font-semibold text-brand hover:underline">Kelola tempat perawatan</Link>}
            >
              <div className="grid grid-cols-3 gap-2">
                {[
                  { label: "Total tempat perawatan", value: data.bedUsage.total, tone: "text-fg", bg: "bg-bg/70" },
                  { label: "Dipakai", value: data.bedUsage.used, tone: "text-warning", bg: "bg-warning-soft/60" },
                  { label: "Kosong", value: data.bedUsage.free, tone: "text-success", bg: "bg-success-soft/60" },
                ].map((item) => (
                  <div key={item.label} className={`rounded-md border border-line px-2.5 py-2.5 text-center ${item.bg}`}>
                    <p className={`tabular font-serif text-[24px] font-bold leading-none ${item.tone}`}>{item.value}</p>
                    <p className="mt-1 text-[11px] font-medium text-muted">{item.label}</p>
                  </div>
                ))}
              </div>
              <p className="mt-2 text-[11px] leading-relaxed text-muted">
                Tempat perawatan dihitung sedang dipakai bila ada reservasi berjalan pada jam ini.
              </p>

              <div className="mt-3 space-y-2">
                {data.beds.length === 0 ? (
                  <p className="rounded border border-dashed border-line px-3 py-2 text-[12px] text-muted">Belum ada tempat perawatan aktif.</p>
                ) : (
                  data.beds.map((bed) => (
                    <div key={bed.id} className="rounded border border-line px-3 py-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[12px] font-semibold text-fg">
                          {bed.name} <span className="font-normal text-muted">· {bed.area}</span>
                        </p>
                        <Badge tone={bed.current ? "warning" : "success"}>
                          {bed.current ? "Dipakai" : "Kosong"}
                        </Badge>
                      </div>
                      {bed.current ? (
                        <p className="mt-1 text-[11px] leading-snug text-muted">
                          {bed.current.guestName} · {bed.current.service.name} · {minutesToHHMM(bed.current.startMinute)}–{minutesToHHMM(bed.current.endMinute)} WITA
                        </p>
                      ) : (
                        <p className="mt-1 text-[11px] text-muted">Siap digunakan untuk reservasi berikutnya.</p>
                      )}
                    </div>
                  ))
                )}
              </div>
            </AdminCard>
          </div>

          {/* Kalender mingguan */}
          <AdminCard
            title="Kalender minggu ini"
            description="Klik tanggal untuk melihat detail jadwal hari tersebut."
            action={
              <Link href="/admin/kalender" className="text-[12px] font-semibold text-brand hover:underline">
                Buka kalender lengkap
              </Link>
            }
          >
            <div className="grid grid-cols-7 gap-2">
              {data.week.map((day) => {
                const isToday = day.date === today;
                const weekday = new Intl.DateTimeFormat("id-ID", { weekday: "short", timeZone: "UTC" }).format(new Date(`${day.date}T00:00:00Z`));
                const month = new Intl.DateTimeFormat("id-ID", { month: "short", timeZone: "UTC" }).format(new Date(`${day.date}T00:00:00Z`));
                return (
                  <Link
                    key={day.date}
                    href={`/admin/kalender?date=${day.date}`}
                    className={[
                      "rounded-md border px-2 py-3 text-center transition-colors",
                      isToday
                        ? "border-accent bg-accent-soft/50"
                        : "border-line bg-surface hover:border-line-strong hover:bg-bg/60",
                    ].join(" ")}
                  >
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">{weekday}</p>
                    <p className={`tabular mt-1 font-serif text-[22px] font-bold leading-none ${isToday ? "text-brand" : "text-fg"}`}>
                      {day.date.slice(8)}
                    </p>
                    <p className="mt-0.5 text-[10px] uppercase tracking-wide text-muted">{month}</p>
                    <p className={`mt-2 text-[11px] font-medium ${day.count === 0 ? "text-muted" : "text-fg"}`}>
                      {day.count} reservasi
                    </p>
                    {day.pending > 0 ? (
                      <p className="mt-0.5 text-[10px] font-semibold text-warning">{day.pending} menunggu</p>
                    ) : (
                      <p className="mt-0.5 text-[10px] text-muted">{isToday ? "Hari ini" : "\u00A0"}</p>
                    )}
                  </Link>
                );
              })}
            </div>
          </AdminCard>

          {/* Terapis + pembayaran */}
          <div className="grid items-start gap-4 xl:grid-cols-[1fr_1.15fr]">
            <AdminCard
              title="Jadwal terapis hari ini"
              description={`${data.therapists.length} terapis aktif`}
              action={<Link href="/admin/terapis" className="text-[12px] font-semibold text-brand hover:underline">Kelola</Link>}
              bodyClassName="px-0 py-0 sm:px-0"
            >
              {data.therapists.length === 0 ? (
                <EmptyState icon={Users} title="Belum ada terapis aktif" />
              ) : (
                <ul className="divide-y divide-line">
                  {data.therapists.map((therapist) => (
                    <li key={therapist.id} className="px-4 py-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-[13px] font-semibold text-fg">{therapist.name}</p>
                          <p className="mt-0.5 text-[11px] text-muted">
                            {therapist.schedule
                              ? `${minutesToHHMM(therapist.schedule.startMinute)}–${minutesToHHMM(therapist.schedule.endMinute)} WITA`
                              : "Tidak ada jadwal hari ini"}
                          </p>
                        </div>
                        {therapist.timeOff ? <Badge tone="danger">Cuti</Badge> : null}
                      </div>
                      {therapist.assignments.length === 0 ? (
                        <p className="mt-1.5 text-[11px] text-muted">Belum ada penugasan.</p>
                      ) : (
                        <ul className="mt-1.5 space-y-1">
                          {therapist.assignments.map((assignment) => (
                            <li key={assignment.id} className="flex items-center gap-2 text-[11px]">
                              <span className="tabular w-10 shrink-0 font-semibold text-brand">{minutesToHHMM(assignment.startMinute)}</span>
                              <span className="truncate text-fg">{assignment.service.name}</span>
                              <span className="ml-auto shrink-0 text-muted">{assignment.guestName.split(" ")[0]}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </AdminCard>

            <AdminCard
              title="Ringkasan pembayaran"
              description="Uang yang sudah diterima dibedakan dari nilai reservasi."
              action={<Link href="/admin/laporan" className="text-[12px] font-semibold text-brand hover:underline">Lihat laporan</Link>}
            >
              <div className="grid gap-4 sm:grid-cols-2">
                {[
                  { label: "Uang masuk hari ini", value: data.payments.today, note: "Dari pembayaran yang sudah dicatat.", strong: true },
                  { label: "Uang masuk bulan ini", value: data.payments.month, note: "Dari pembayaran yang sudah dicatat.", strong: true },
                  { label: "Nilai reservasi hari ini", value: data.payments.estimateToday, note: "Termasuk reservasi yang belum dibayar." },
                  { label: "Nilai reservasi bulan ini", value: data.payments.estimateMonth, note: "Termasuk reservasi yang belum dibayar." },
                ].map((item) => (
                  <div key={item.label} className="rounded-md border border-line bg-bg/40 px-3.5 py-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">{item.label}</p>
                    <p className={`tabular mt-1.5 font-serif text-xl font-bold ${item.strong ? "text-success" : "text-fg"}`}>
                      {rupiah(item.value)}
                    </p>
                    <p className="mt-1 text-[11px] leading-snug text-muted">{item.note}</p>
                  </div>
                ))}
              </div>
              <p className="mt-4 flex items-start gap-2 border-t border-line pt-3 text-[12px] text-muted">
                <Clock className="mt-0.5 h-4 w-4 shrink-0" />
                Jam operasional {minutesToHHMM(data.settings.openMinute)}–{minutesToHHMM(data.settings.closeMinute)} WITA · jeda antar perawatan {data.settings.bufferMinutes} menit.
              </p>
            </AdminCard>
          </div>
        </>
      ) : null}

      <ReservationDetailModal
        reservation={selected}
        open={!!selected}
        onClose={() => setSelected(null)}
        onChanged={(updated) => {
          setSelected(updated);
          void load();
        }}
      />
    </div>
  );
}
