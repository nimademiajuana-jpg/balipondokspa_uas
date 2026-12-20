"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  CalendarRange,
  CircleDollarSign,
  FileDown,
  FilterX,
  RefreshCw,
  ReceiptText,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/input";
import { EmptyState, ErrorState, PageHeader } from "@/components/ui/feedback";
import { Badge, PaymentBadge, StatusBadge } from "@/components/ui/status-badge";
import { AdminCard, StatCard, TableShell, Td, Th } from "@/components/admin/ui";
import { DailyBarChart } from "@/components/admin/daily-chart";
import { apiFetch, errorMessage } from "@/lib/api-client";
import { isDemoMode } from "@/lib/demo-mode";
import {
  formatDateID,
  formatDateTimeID,
  formatShortDateID,
  minutesToHHMM,
  nominal,
  rupiah,
  todayISO,
} from "@/lib/utils";

type BookingRow = {
  id: string;
  code: string;
  date: string;
  startMinute: number;
  endMinute: number;
  guestName: string;
  guests: number;
  serviceName: string;
  serviceCategory: string;
  durationMinutes: number;
  totalAmount: number;
  paidAmount: number;
  method: string | null;
  paidAt: string | null;
  therapists: string;
  therapistCount: number;
  status: string;
  paymentStatus: string;
};

type ReportData = {
  range: { from: string; to: string };
  filters: {
    date: string;
    month: string;
    from: string;
    to: string;
    paymentStatus: string;
    status: string;
  };
  summary: {
    totalReservations: number;
    activeReservations: number;
    completed: number;
    cancelled: number;
    estimatedValue: number;
    receivedValue: number;
    receivableValue: number;
    unpaidCount: number;
    totalBilled: number;
    totalGuests: number;
  };
  byStatus: Record<string, number>;
  byWorkflow: Record<string, number>;
  topServices: { name: string; category: string; count: number; value: number }[];
  nationalities: { name: string; count: number }[];
  daily: { date: string; reservations: number; revenue: number }[];
  bookings: BookingRow[];
  transactions: {
    id: string;
    amount: number;
    method: string;
    paidAt: string;
    recordedBy: string;
    reservation: { code: string; guestName: string; date: string; service: { name: string } };
  }[];
};

type Filters = {
  date: string;
  month: string;
  from: string;
  to: string;
  paymentStatus: string;
  status: string;
};

const EMPTY_FILTERS: Filters = {
  date: "",
  month: "",
  from: "",
  to: "",
  paymentStatus: "ALL",
  status: "ALL",
};

const STATUS_LABEL: Record<string, string> = {
  PENDING: "Menunggu Konfirmasi",
  CONFIRMED: "Dikonfirmasi",
  RESCHEDULED: "Dijadwalkan Ulang",
  COMPLETED: "Layanan Selesai",
  REJECTED: "Ditolak",
  CANCELLED: "Dibatalkan",
};

const PAYMENT_LABEL: Record<string, string> = {
  PAID: "Sudah Dibayar",
  UNPAID: "Belum Dibayar",
};

const STATUS_ORDER = ["PENDING", "CONFIRMED", "RESCHEDULED", "COMPLETED", "REJECTED", "CANCELLED"] as const;

const STATUS_TONE: Record<string, "warning" | "info" | "success" | "danger"> = {
  PENDING: "warning",
  CONFIRMED: "info",
  RESCHEDULED: "info",
  COMPLETED: "success",
  REJECTED: "danger",
  CANCELLED: "danger",
};

const STATUS_OPTIONS = [
  ["ALL", "Semua status reservasi"],
  ["PENDING", "Menunggu Konfirmasi"],
  ["CONFIRMED", "Dikonfirmasi"],
  ["RESCHEDULED", "Dijadwalkan Ulang"],
  ["COMPLETED", "Layanan Selesai"],
  ["REJECTED", "Ditolak"],
  ["CANCELLED", "Dibatalkan"],
] as const;

const METHOD_LABEL: Record<string, string> = {
  CASH: "Tunai",
  DEBIT: "Kartu debit",
  CREDIT: "Kartu kredit",
  TRANSFER: "Transfer",
  QRIS: "QRIS",
};

function buildParams(filters: Filters, scope: "filtered" | "all") {
  const params = new URLSearchParams();
  if (scope === "filtered") {
    if (filters.date) params.set("date", filters.date);
    if (filters.month) params.set("month", filters.month);
    if (filters.from) params.set("from", filters.from);
    if (filters.to) params.set("to", filters.to);
    if (filters.paymentStatus !== "ALL") params.set("paymentStatus", filters.paymentStatus);
    if (filters.status !== "ALL") params.set("status", filters.status);
  }
  params.set("scope", scope);
  return params;
}

export function ReportsPage() {
  const today = todayISO();
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [data, setData] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState<"filtered" | "all" | null>(null);

  const hasFilters = useMemo(
    () =>
      !!filters.date ||
      !!filters.month ||
      !!filters.from ||
      !!filters.to ||
      filters.paymentStatus !== "ALL" ||
      filters.status !== "ALL",
    [filters],
  );

  const load = useCallback(async (current: Filters, silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const params = buildParams(current, "filtered");
      setData(await apiFetch<ReportData>(`/api/admin/reports?${params.toString()}`));
    } catch (err) {
      if (!silent) setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  // Data laporan otomatis menyesuaikan filter yang dipilih.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load(filters);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [filters, load]);

  useEffect(() => {
    const onFocus = () => void load(filters, true);
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [filters, load]);

  function update<K extends keyof Filters>(key: K, value: Filters[K]) {
    setFilters((current) => {
      const next = { ...current, [key]: value };
      // Pilihan rentang saling eksklusif agar filter tidak saling menimpa
      // diam-diam (mis. tanggal selalu menang atas bulan di API).
      if (value) {
        if (key === "date") {
          next.month = "";
          next.from = "";
          next.to = "";
        } else if (key === "month") {
          next.date = "";
          next.from = "";
          next.to = "";
        } else if (key === "from" || key === "to") {
          next.date = "";
          next.month = "";
        }
      }
      return next;
    });
  }

  function resetFilters() {
    setFilters({ ...EMPTY_FILTERS });
  }

  async function exportPdf(scope: "filtered" | "all") {
    setExporting(scope);
    try {
      if (isDemoMode()) {
        const rows =
          scope === "all"
            ? (await apiFetch<ReportData>(`/api/admin/reports?${buildParams(filters, "all").toString()}`)).bookings
            : (data?.bookings ?? []);
        const header = ["Kode", "Tanggal", "Tamu", "Layanan", "Total", "Dibayar", "Status Reservasi", "Status Pembayaran"];
        const body = rows.map((row) => [
          row.code,
          row.date,
          row.guestName,
          row.serviceName,
          row.totalAmount,
          row.paidAmount,
          STATUS_LABEL[row.status] ?? row.status,
          PAYMENT_LABEL[row.paymentStatus] ?? row.paymentStatus,
        ]);
        const csv = [header, ...body].map((row) => row.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(",")).join("\n");
        const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = `laporan-demo-${scope === "all" ? "semua-" : ""}${today}.csv`;
        anchor.click();
        URL.revokeObjectURL(url);
        toast.success("Laporan demo diunduh sebagai CSV.");
        return;
      }

      const params = buildParams(filters, scope);
      const response = await fetch(`/api/admin/reports/export.pdf?${params.toString()}`, {
        credentials: "include",
      });
      if (!response.ok) {
        let message = "Gagal membuat PDF.";
        try {
          const payload = (await response.json()) as { error?: string };
          if (payload.error) message = payload.error;
        } catch {
          /* ignore */
        }
        throw new Error(message);
      }
      const blob = await response.blob();
      const disposition = response.headers.get("Content-Disposition") ?? "";
      const match = disposition.match(/filename="([^"]+)"/);
      const filename = match?.[1] ?? `laporan-pembayaran-${today}.pdf`;
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = filename;
      anchor.click();
      URL.revokeObjectURL(url);
      toast.success("PDF laporan berhasil diunduh.");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setExporting(null);
    }
  }

  const highestReservationDay = data?.daily.reduce<(typeof data.daily)[number] | null>(
    (best, day) => (day.reservations > (best?.reservations ?? 0) ? day : best),
    null,
  ) ?? null;
  const highestRevenueDay = data?.daily.reduce<(typeof data.daily)[number] | null>(
    (best, day) => (day.revenue > (best?.revenue ?? 0) ? day : best),
    null,
  ) ?? null;
  const maxServiceCount = Math.max(1, ...(data?.topServices.map((service) => service.count) ?? [1]));
  const rankedCounts = data
    ? [...new Set(data.topServices.map((service) => service.count))].sort((a, b) => b - a)
    : [];

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Laporan"
        title="Laporan operasional"
        description="Filter harian, bulanan, rentang tanggal, status reservasi, dan status pembayaran dalam satu laporan."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => void load(filters)} loading={loading}>
              <RefreshCw className="h-4 w-4" /> Muat ulang
            </Button>
            <Button variant="secondary" onClick={() => void exportPdf("filtered")} loading={exporting === "filtered"}>
              <FileDown className="h-4 w-4" /> PDF filter
            </Button>
            <Button onClick={() => void exportPdf("all")} loading={exporting === "all"}>
              <FileDown className="h-4 w-4" /> PDF semua data
            </Button>
          </div>
        }
      />

      <AdminCard
        title="Filter laporan"
        description="Semua filter dapat dikombinasikan. Laporan diperbarui otomatis saat filter berubah."
        action={
          <Button size="sm" variant="ghost" onClick={resetFilters} disabled={!hasFilters}>
            <FilterX className="h-3.5 w-3.5" /> Reset filter
          </Button>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Harian (tanggal)" htmlFor="rf-date">
            <Input
              id="rf-date"
              type="date"
              value={filters.date}
              onChange={(e) => update("date", e.target.value)}
              className="h-9 py-1 text-[12px]"
            />
          </Field>
          <Field label="Bulanan" htmlFor="rf-month">
            <Input
              id="rf-month"
              type="month"
              value={filters.month}
              onChange={(e) => update("month", e.target.value)}
              className="h-9 py-1 text-[12px]"
            />
          </Field>
          <Field label="Status pembayaran" htmlFor="rf-payment">
            <Select
              id="rf-payment"
              value={filters.paymentStatus}
              onChange={(e) => update("paymentStatus", e.target.value)}
              className="h-9 py-1 text-[12px]"
            >
              <option value="ALL">Semua pembayaran</option>
              <option value="PAID">Sudah Dibayar</option>
              <option value="UNPAID">Belum Dibayar</option>
            </Select>
          </Field>
          <Field label="Dari tanggal" htmlFor="rf-from">
            <Input
              id="rf-from"
              type="date"
              value={filters.from}
              max={filters.to || undefined}
              onChange={(e) => update("from", e.target.value)}
              className="h-9 py-1 text-[12px]"
            />
          </Field>
          <Field label="Sampai tanggal" htmlFor="rf-to">
            <Input
              id="rf-to"
              type="date"
              value={filters.to}
              min={filters.from || undefined}
              onChange={(e) => update("to", e.target.value)}
              className="h-9 py-1 text-[12px]"
            />
          </Field>
          <Field label="Status reservasi" htmlFor="rf-status">
            <Select
              id="rf-status"
              value={filters.status}
              onChange={(e) => update("status", e.target.value)}
              className="h-9 py-1 text-[12px]"
            >
              {STATUS_OPTIONS.map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </Select>
          </Field>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-muted">
          <CalendarRange className="h-3.5 w-3.5" />
          {data ? (
            <span>
              Menampilkan {formatShortDateID(data.range.from)} – {formatShortDateID(data.range.to)} · {data.summary.totalReservations} reservasi
            </span>
          ) : (
            <span>Memuat rentang laporan…</span>
          )}
          <div className="ml-auto flex flex-wrap gap-1">
            <Button size="sm" variant="ghost" onClick={() => update("date", today)}>Hari ini</Button>
            <Button size="sm" variant="ghost" onClick={() => update("month", today.slice(0, 7))}>Bulan ini</Button>
          </div>
        </div>
      </AdminCard>

      {error ? <ErrorState message={error} onRetry={() => void load(filters)} /> : null}

      {loading && !data ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="skeleton h-24 rounded-md" />)}</div>
      ) : data ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Total reservasi"
              value={data.summary.totalReservations}
              hint={`${data.summary.completed} layanan selesai · ${data.summary.cancelled} batal/ditolak`}
              icon={ReceiptText}
            />
            <StatCard
              label="Pembayaran diterima"
              value={rupiah(data.summary.receivedValue)}
              hint={`${data.transactions.length} transaksi Sudah Dibayar tercatat`}
              icon={CircleDollarSign}
              tone="success"
            />
            <StatCard
              label="Total tagihan"
              value={rupiah(data.summary.totalBilled)}
              hint={`${data.summary.totalGuests} tamu pada hasil filter`}
              icon={TrendingUp}
            />
            <StatCard
              label="Belum dibayar"
              value={rupiah(data.summary.receivableValue)}
              hint={`${data.summary.unpaidCount} reservasi aktif belum dibayar`}
              icon={Wallet}
              tone="warning"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-md border border-line bg-surface p-3">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-1">
                <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">Status reservasi</p>
                <p className="text-[10px] text-muted">Terpisah dari status pembayaran</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {STATUS_ORDER.map((status) => (
                  <Badge key={status} tone={STATUS_TONE[status]}>
                    {STATUS_LABEL[status]}: {data.byStatus[status] ?? 0}
                  </Badge>
                ))}
              </div>
            </div>
            <div className="rounded-md border border-line bg-surface p-3">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-1">
                <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">Status pembayaran</p>
                <p className="text-[10px] text-muted">Berdasarkan reservasi pada hasil filter</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Badge tone="success">
                  {PAYMENT_LABEL.PAID}: {data.bookings.filter((b) => b.paymentStatus === "PAID").length}
                </Badge>
                <Badge tone="warning">
                  {PAYMENT_LABEL.UNPAID}: {data.bookings.filter((b) => b.paymentStatus === "UNPAID").length}
                </Badge>
              </div>
            </div>
          </div>

          <AdminCard
            title={`Detail reservasi (${data.bookings.length})`}
            description="Data sesuai filter aktif. Kolom status menampilkan status reservasi dan status pembayaran secara terpisah."
            bodyClassName="px-0 py-0 sm:px-0"
          >
            {data.bookings.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  title={hasFilters ? "Tidak ada reservasi yang cocok" : "Belum ada data reservasi"}
                  description={
                    hasFilters
                      ? "Ubah atau reset filter untuk melihat data reservasi lain."
                      : "Data akan muncul otomatis setelah reservasi dibuat pelanggan."
                  }
                  action={hasFilters ? <Button variant="secondary" onClick={resetFilters}>Reset filter</Button> : undefined}
                />
              </div>
            ) : (
              <TableShell tableClassName="min-w-[1120px]">
                <thead>
                  <tr>
                    <Th>Kode reservasi</Th>
                    <Th>Tanggal layanan</Th>
                    <Th>Nama pelanggan</Th>
                    <Th>Layanan / paket</Th>
                    <Th className="text-center">Jumlah orang</Th>
                    <Th className="text-right">Total tagihan</Th>
                    <Th className="text-right">Jumlah dibayar</Th>
                    <Th>Metode pembayaran</Th>
                    <Th>Nama terapis</Th>
                    <Th>Status Reservasi &amp; Pembayaran</Th>
                  </tr>
                </thead>
                <tbody>
                  {data.bookings.map((booking) => (
                    <tr key={booking.id} className="transition-colors hover:bg-accent-soft/20">
                      <Td className="whitespace-nowrap font-mono text-[10px] font-semibold text-fg">{booking.code}</Td>
                      <Td className="whitespace-nowrap text-[12px] text-fg">{formatDateID(booking.date)}</Td>
                      <Td>
                        <p className="text-[12px] font-medium text-fg">{booking.guestName}</p>
                        <p className="text-[10px] text-muted">{minutesToHHMM(booking.startMinute)}–{minutesToHHMM(booking.endMinute)}</p>
                      </Td>
                      <Td>
                        <p className="text-[12px] text-fg">{booking.serviceName}</p>
                        <p className="mt-0.5 text-[10px] text-muted">
                          {booking.durationMinutes} menit · {booking.serviceCategory === "PACKAGE" ? "Paket" : "Layanan"}
                        </p>
                      </Td>
                      <Td className="tabular text-center text-[12px] text-fg">{booking.guests}</Td>
                      <Td className="tabular whitespace-nowrap text-right text-[12px] text-fg">{nominal(booking.totalAmount)}</Td>
                      <Td className="tabular whitespace-nowrap text-right text-[12px] text-fg">{nominal(booking.paidAmount)}</Td>
                      <Td className="whitespace-nowrap text-[11px] text-fg">
                        {booking.method ? METHOD_LABEL[booking.method] ?? booking.method : <span className="text-muted">—</span>}
                      </Td>
                      <Td className="max-w-[170px] text-[11px] text-fg">
                        {booking.therapists || <span className="text-muted">Belum ditugaskan</span>}
                      </Td>
                      <Td>
                        <div className="flex flex-col items-start gap-1">
                          <span className="text-[9px] font-semibold uppercase tracking-wider text-muted">Status Reservasi</span>
                          <StatusBadge status={booking.status} />
                          <span className="mt-0.5 text-[9px] font-semibold uppercase tracking-wider text-muted">Status Pembayaran</span>
                          <PaymentBadge status={booking.paymentStatus} />
                        </div>
                      </Td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-bg/60">
                    <Td className="text-[11px] font-semibold text-muted" />
                    <Td className="text-[11px] font-semibold text-muted" />
                    <Td className="text-[11px] font-semibold text-muted" />
                    <Td className="whitespace-nowrap text-right text-[10px] font-semibold uppercase tracking-wider text-muted">Total</Td>
                    <Td className="tabular text-center text-[12px] font-bold text-fg">{data.summary.totalGuests}</Td>
                    <Td className="tabular whitespace-nowrap text-right text-[12px] font-bold text-fg">{nominal(data.summary.totalBilled)}</Td>
                    <Td className="tabular whitespace-nowrap text-right text-[12px] font-bold text-success">{nominal(data.summary.receivedValue)}</Td>
                    <Td className="text-[11px] font-semibold text-muted" />
                    <Td className="text-[11px] font-semibold text-muted" />
                    <Td className="text-[11px] font-semibold text-muted" />
                  </tr>
                </tfoot>
              </TableShell>
            )}
          </AdminCard>

          <div className="grid gap-4">
            <AdminCard
              title="Reservasi per hari"
              description={`${formatShortDateID(data.range.from)} – ${formatShortDateID(data.range.to)}`}
              action={
                highestReservationDay && highestReservationDay.reservations > 0 ? (
                  <Badge tone="warning">
                    Tertinggi · {formatShortDateID(highestReservationDay.date)} · {highestReservationDay.reservations} reservasi
                  </Badge>
                ) : null
              }
            >
              <DailyBarChart
                points={data.daily.map((day) => ({ date: day.date, value: day.reservations }))}
                kind="count"
                axisTitle="Jumlah reservasi"
                barClassName="bg-brand/80 group-hover:bg-brand"
                highestClassName="bg-accent"
                accentTextClassName="text-accent"
                emptyMessage="Belum ada reservasi pada rentang tanggal ini."
                emptyHint="Data akan muncul otomatis setelah reservasi dibuat pelanggan."
              />
            </AdminCard>

            <AdminCard
              title="Pembayaran diterima per hari"
              description="Berdasarkan tanggal pembayaran dicatat"
              action={
                highestRevenueDay && highestRevenueDay.revenue > 0 ? (
                  <Badge tone="success">
                    Tertinggi · {formatShortDateID(highestRevenueDay.date)} · {rupiah(highestRevenueDay.revenue)}
                  </Badge>
                ) : null
              }
            >
              <DailyBarChart
                points={data.daily.map((day) => ({ date: day.date, value: day.revenue }))}
                kind="currency"
                axisTitle="Pembayaran (Rupiah)"
                barClassName="bg-success/75 group-hover:bg-success"
                highestClassName="bg-success"
                accentTextClassName="text-success"
                emptyMessage="Belum ada pembayaran diterima pada rentang tanggal ini."
                emptyHint="Data akan muncul otomatis setelah pembayaran dicatat admin."
              />
            </AdminCard>
          </div>

          <div className="grid items-start gap-4 lg:grid-cols-[0.85fr_1.15fr]">
            <div className="space-y-4">
              <AdminCard title="Layanan paling banyak dipesan" description="Diurutkan berdasarkan jumlah pemesanan" bodyClassName="px-0 py-0 sm:px-0">
                {data.topServices.length === 0 ? <EmptyState title="Belum ada data" description="Belum ada reservasi aktif pada filter ini." /> : (
                  <TableShell tableClassName="min-w-[380px]">
                    <thead>
                      <tr>
                        <Th className="w-8 text-right">#</Th>
                        <Th>Layanan</Th>
                        <Th className="text-right">Jumlah</Th>
                        <Th className="text-right">Pendapatan</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.topServices.map((service) => {
                        const isTop = service.count === maxServiceCount;
                        const rank = rankedCounts.indexOf(service.count) + 1;
                        return (
                          <tr key={service.name} className={isTop ? "bg-accent-soft/25" : ""}>
                            <Td className="tabular text-right text-[11px] text-muted">{rank}</Td>
                            <Td>
                              <p className="flex flex-wrap items-center gap-1.5 text-[12px] font-medium text-fg">
                                {service.name}
                                {isTop ? <Badge tone="warning">Teratas</Badge> : null}
                              </p>
                              <p className="text-[10px] text-muted">{service.category === "PACKAGE" ? "Paket" : "Layanan"}</p>
                              <div className="mt-1.5 h-1 w-full max-w-[160px] overflow-hidden rounded-full bg-line/60">
                                <div
                                  className={isTop ? "h-full rounded-full bg-accent" : "h-full rounded-full bg-brand/50"}
                                  style={{ width: `${(service.count / maxServiceCount) * 100}%` }}
                                />
                              </div>
                            </Td>
                            <Td className="tabular text-right text-[12px] font-semibold">{service.count}</Td>
                            <Td className="tabular whitespace-nowrap text-right text-[12px] text-muted">{nominal(service.value)}</Td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </TableShell>
                )}
              </AdminCard>

              <AdminCard title="Kewarganegaraan tamu" description="Dari reservasi aktif pada filter ini" bodyClassName="px-0 py-0 sm:px-0">
                {data.nationalities.length === 0 ? (
                  <EmptyState title="Belum ada data kewarganegaraan" description="Kewarganegaraan terisi saat tamu mendaftar akun atau mengisi data reservasi." />
                ) : (
                  <TableShell tableClassName="min-w-[320px]">
                    <thead>
                      <tr>
                        <Th>Kewarganegaraan</Th>
                        <Th className="text-right">Tamu</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.nationalities.map((item) => (
                        <tr key={item.name}>
                          <Td className="text-[12px] text-fg">{item.name}</Td>
                          <Td className="tabular text-right text-[12px] font-semibold">{item.count}</Td>
                        </tr>
                      ))}
                    </tbody>
                  </TableShell>
                )}
              </AdminCard>
            </div>

            <AdminCard
              title={`Riwayat transaksi (${data.transactions.length})`}
              description="Hanya pembayaran Sudah Dibayar yang tercatat pada filter ini"
              bodyClassName="px-0 py-0 sm:px-0"
            >
              {data.transactions.length === 0 ? (
                <EmptyState title="Belum ada transaksi" description="Belum ada pembayaran diterima. Catat pembayaran dari halaman reservasi atau pembayaran." />
              ) : (
                <TableShell tableClassName="min-w-[560px]">
                  <thead>
                    <tr>
                      <Th>Kode</Th>
                      <Th>Pelanggan</Th>
                      <Th>Metode</Th>
                      <Th>Waktu bayar</Th>
                      <Th className="text-right">Nominal</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.transactions.map((transaction) => (
                      <tr key={transaction.id}>
                        <Td className="whitespace-nowrap font-mono text-[10px] text-muted">{transaction.reservation.code}</Td>
                        <Td>
                          <p className="text-[12px] font-medium text-fg">{transaction.reservation.guestName}</p>
                          <p className="text-[10px] text-muted">{transaction.reservation.service.name}</p>
                        </Td>
                        <Td className="whitespace-nowrap text-[11px]">{METHOD_LABEL[transaction.method] ?? transaction.method}</Td>
                        <Td className="whitespace-nowrap text-[11px] text-muted">{formatDateTimeID(transaction.paidAt)} WITA</Td>
                        <Td className="tabular whitespace-nowrap text-right text-[12px] font-semibold text-fg">{nominal(transaction.amount)}</Td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-bg/60">
                      <Td className="font-semibold text-[11px] text-fg" />
                      <Td className="font-semibold text-[11px] text-fg" />
                      <Td className="font-semibold text-[11px] text-fg" />
                      <Td className="whitespace-nowrap text-right text-[10px] font-semibold uppercase tracking-wider text-muted">Total diterima</Td>
                      <Td className="tabular whitespace-nowrap text-right text-[12px] font-bold text-success">{nominal(data.summary.receivedValue)}</Td>
                    </tr>
                  </tfoot>
                </TableShell>
              )}
            </AdminCard>
          </div>

          <p className="text-[11px] leading-relaxed text-muted">
            Catatan: <strong className="text-fg">Pembayaran diterima</strong> hanya menjumlahkan transaksi pembayaran yang benar-benar dicatat.
            <strong className="text-fg"> Total tagihan</strong> menjumlahkan seluruh reservasi pada hasil filter, termasuk yang belum dibayar.
            Grafik reservasi memakai tanggal reservasi; grafik pembayaran memakai tanggal pembayaran dicatat.
          </p>
        </>
      ) : null}
    </div>
  );
}
