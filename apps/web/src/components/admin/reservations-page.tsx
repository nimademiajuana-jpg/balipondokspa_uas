"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  FilterX,
  Plus,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { EmptyState, ErrorState, PageHeader } from "@/components/ui/feedback";
import { PaymentBadge, StatusBadge } from "@/components/ui/status-badge";
import { workflowStatus } from "@/lib/status";
import { AdminCard, TableShell, Td, Th } from "@/components/admin/ui";
import { ReservationDetailModal } from "@/components/admin/reservation-detail";
import { CreateReservationModal } from "@/components/admin/create-reservation-modal";
import { apiFetch, errorMessage } from "@/lib/api-client";
import type { Reservation } from "@/lib/types";
import { formatDateID, minutesToHHMM, nominal, relativeDate } from "@/lib/utils";

type ListResponse = {
  reservations: Reservation[];
  pagination: { page: number; perPage: number; total: number; pages: number };
  counts: Record<string, number>;
  workflowCounts: Record<string, number>;
};

const STATUS_OPTIONS = [
  ["ALL", "Semua status"],
  ["REQUEST_RECEIVED", "Menunggu Konfirmasi"],
  ["PAYMENT_PENDING", "Menunggu Pembayaran"],
  ["PAID", "Lunas"],
  ["SERVICE_COMPLETE", "Layanan Selesai"],
  ["REJECTED", "Ditolak"],
  ["CANCELLED", "Dibatalkan"],
] as const;

export function ReservationsPage({ initialSearch = "" }: { initialSearch?: string }) {
  const [search, setSearch] = useState(initialSearch);
  const [debounced, setDebounced] = useState(initialSearch.trim());
  const [workflow, setWorkflow] = useState("ALL");
  const [date, setDate] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<ListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Reservation | null>(null);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    setPage(1);
  }, [debounced, workflow, date]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ page: String(page), perPage: "20" });
      if (debounced) params.set("search", debounced);
      if (workflow !== "ALL") params.set("workflow", workflow);
      if (date) params.set("date", date);
      const response = await apiFetch<ListResponse>(`/api/admin/reservations?${params.toString()}`);
      setData(response);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [page, debounced, workflow, date]);

  useEffect(() => {
    void load();
  }, [load]);

  function resetFilters() {
    setSearch("");
    setDebounced("");
    setWorkflow("ALL");
    setDate("");
  }

  function handleChanged(updated: Reservation) {
    setSelected(updated);
    setData((prev) =>
      prev
        ? {
            ...prev,
            reservations: prev.reservations.map((r) => (r.id === updated.id ? updated : r)),
          }
        : prev,
    );
    void load();
  }

  const counts = data?.workflowCounts ?? {};
  const hasFilters = !!debounced || workflow !== "ALL" || !!date;

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Operasional"
        title="Reservasi"
        description="Kelola permintaan reservasi, konfirmasi admin, pembayaran, penugasan terapis & tempat perawatan, dan penyelesaian layanan."
        actions={
          <Button onClick={() => setCreating(true)}>
            <Plus className="h-4 w-4" /> Input Reservasi
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {[
          ["REQUEST_RECEIVED", "Menunggu Konfirmasi", "border-warning/30 bg-warning-soft text-[#6f5310]"],
          ["PAYMENT_PENDING", "Menunggu Pembayaran", "border-[#3c536e]/25 bg-[#eef2f7] text-[#33485e]"],
          ["PAID", "Lunas", "border-success/25 bg-success-soft text-success"],
          ["SERVICE_COMPLETE", "Layanan Selesai", "border-line bg-[#f1eee8] text-muted"],
          ["REJECTED", "Ditolak", "border-danger/20 bg-danger-soft text-danger"],
          ["CANCELLED", "Dibatalkan", "border-danger/20 bg-danger-soft text-danger"],
        ].map(([key, label, className]) => (
          <div key={key} className={`rounded-md border px-3 py-2 ${className}`}>
            <p className="tabular text-lg font-semibold leading-none">{counts[key] ?? 0}</p>
            <p className="mt-1 text-[10px] font-medium uppercase tracking-wider opacity-80">{label}</p>
          </div>
        ))}
      </div>

      <AdminCard bodyClassName="px-0 py-0 sm:px-0">
        <div className="flex flex-col gap-2 border-b border-line p-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama, nomor telepon, atau kode…"
              className="pl-9"
              aria-label="Cari reservasi"
            />
          </div>
          <div className="flex gap-2">
            <Select
              value={workflow}
              onChange={(e) => setWorkflow(e.target.value)}
              aria-label="Filter status"
              className="min-w-[170px]"
            >
              {STATUS_OPTIONS.map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </Select>
            <Input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              aria-label="Filter tanggal"
              className="w-[150px]"
            />
            <Button variant="secondary" size="icon" onClick={resetFilters} title="Reset filter" aria-label="Reset filter">
              <FilterX className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {error ? <div className="p-4"><ErrorState message={error} onRetry={load} /></div> : null}

        {loading && !data ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="skeleton h-11 rounded" />
            ))}
          </div>
        ) : data && data.reservations.length === 0 ? (
          <EmptyState
            icon={SlidersHorizontal}
            title={hasFilters ? "Tidak ada reservasi yang cocok" : "Belum ada reservasi"}
            description={
              hasFilters
                ? "Ubah kata kunci, status, atau tanggal untuk melihat reservasi lain."
                : "Reservasi dari pelanggan akan muncul di sini."
            }
            action={
              hasFilters ? (
                <Button variant="secondary" onClick={resetFilters}>Reset filter</Button>
              ) : (
                <Button onClick={() => setCreating(true)}><CalendarPlus className="h-4 w-4" /> Input reservasi</Button>
              )
            }
          />
        ) : data ? (
          <TableShell>
            <thead>
              <tr>
                <Th>Kode</Th>
                <Th>Pelanggan</Th>
                <Th>Layanan</Th>
                <Th>Jadwal</Th>
                <Th>Tempat perawatan</Th>
                <Th>Status</Th>
              </tr>
            </thead>
            <tbody>
              {data.reservations.map((reservation) => (
                <tr
                  key={reservation.id}
                  className="cursor-pointer transition-colors hover:bg-accent-soft/20"
                  onClick={() => setSelected(reservation)}
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") setSelected(reservation);
                  }}
                >
                  <Td>
                    <p className="font-mono text-[11px] font-semibold text-fg">{reservation.code}</p>
                    <p className="mt-0.5 text-[10px] text-muted">{relativeDate(reservation.date)}</p>
                  </Td>
                  <Td>
                    <p className="font-medium text-fg">{reservation.guestName}</p>
                    <p className="mt-0.5 text-[11px] text-muted">{reservation.guestPhone} · {reservation.guests} tamu</p>
                  </Td>
                  <Td>
                    <p className="text-fg">{reservation.service.name}</p>
                    <p className="mt-0.5 text-[11px] text-muted">{reservation.service.durationMinutes} menit · {reservation.requiredTherapists} terapis</p>
                  </Td>
                  <Td>
                    <p className="text-fg">{formatDateID(reservation.date)}</p>
                    <p className="mt-0.5 text-[11px] text-muted">{minutesToHHMM(reservation.startMinute)}–{minutesToHHMM(reservation.endMinute)}</p>
                  </Td>
                  <Td>
                    <p className="max-w-[150px] truncate text-fg">
                      {reservation.bed?.name ?? <span className="text-muted">Belum ditetapkan</span>}
                    </p>
                    <p className="mt-0.5 max-w-[150px] truncate text-[11px] text-muted">
                      {reservation.therapists.length
                        ? reservation.therapists.map((t) => t.therapist.name).join(", ")
                        : "Terapis otomatis saat konfirmasi"}
                    </p>
                  </Td>
                  <Td>
                    <div className="flex flex-col items-start gap-1">
                      <span className="text-[9px] font-semibold uppercase tracking-wider text-muted">Reservasi</span>
                      <StatusBadge status={reservation.status} paymentStatus={reservation.paymentStatus} />
                      <span className="mt-0.5 text-[9px] font-semibold uppercase tracking-wider text-muted">Pembayaran</span>
                      <PaymentBadge status={reservation.paymentStatus} />
                      <span className="tabular mt-0.5 text-[11px] text-muted">{nominal(reservation.totalAmount)}</span>
                    </div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </TableShell>
        ) : null}

        {data && data.pagination.total > 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 text-[11px] text-muted">
            <p>
              Menampilkan {(data.pagination.page - 1) * data.pagination.perPage + 1}–
              {Math.min(data.pagination.page * data.pagination.perPage, data.pagination.total)} dari {data.pagination.total}
            </p>
            <div className="flex items-center gap-1">
              <Button
                size="icon"
                variant="secondary"
                disabled={data.pagination.page <= 1}
                onClick={() => setPage((p) => p - 1)}
                aria-label="Halaman sebelumnya"
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span className="px-2 tabular">{data.pagination.page} / {data.pagination.pages}</span>
              <Button
                size="icon"
                variant="secondary"
                disabled={data.pagination.page >= data.pagination.pages}
                onClick={() => setPage((p) => p + 1)}
                aria-label="Halaman berikutnya"
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        ) : null}
      </AdminCard>

      <ReservationDetailModal
        reservation={selected}
        open={!!selected}
        onClose={() => setSelected(null)}
        onChanged={handleChanged}
      />

      <CreateReservationModal
        open={creating}
        onClose={() => setCreating(false)}
        onCreated={(reservation) => {
          setCreating(false);
          setSelected(reservation);
          void load();
        }}
      />
    </div>
  );
}