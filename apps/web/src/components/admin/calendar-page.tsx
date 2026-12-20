"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  CirclePlus,
  Filter,
  List,
  Plus,
  Rows3,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox, Input } from "@/components/ui/input";
import { EmptyState, ErrorState, PageHeader } from "@/components/ui/feedback";
import { AdminCard, TableShell, Td, Th } from "@/components/admin/ui";
import { ReservationDetailModal } from "@/components/admin/reservation-detail";
import { CreateReservationModal } from "@/components/admin/create-reservation-modal";
import { PaymentBadge, StatusBadge } from "@/components/ui/status-badge";
import { apiFetch, errorMessage } from "@/lib/api-client";
import type { CalendarResponse, Reservation } from "@/lib/types";
import {
  addDays,
  formatDateID,
  formatShortDateID,
  minutesToHHMM,
  nominal,
  todayISO,
} from "@/lib/utils";

const HOUR_HEIGHT = 56;
const DAY_VIEW = "day";
const WEEK_VIEW = "week";
const LIST_VIEW = "list";

type View = typeof DAY_VIEW | typeof WEEK_VIEW | typeof LIST_VIEW;
type Resource = "therapist" | "bed";

function weekStart(date: string) {
  const [y, m, d] = date.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const day = dt.getUTCDay(); // 0 = Sunday
  const diff = day === 0 ? -6 : 1 - day; // Monday start
  return addDays(date, diff);
}

function nowMinutes() {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Makassar",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date());
  return Number(parts.find((p) => p.type === "hour")?.value ?? 0) * 60 + Number(parts.find((p) => p.type === "minute")?.value ?? 0);
}

function blockStyle(reservation: Reservation, openMinute: number) {
  const top = ((reservation.startMinute - openMinute) / 60) * HOUR_HEIGHT;
  const height = Math.max(((reservation.endMinute - reservation.startMinute) / 60) * HOUR_HEIGHT, 26);
  return { top: Math.max(top, 0), height };
}

function blockTone(reservation: Reservation) {
  if (reservation.status === "CANCELLED" || reservation.status === "REJECTED") {
    return "border-line bg-bg text-muted/80 line-through";
  }
  if (reservation.status === "COMPLETED") {
    return "border-line bg-[#f1eee8] text-muted";
  }
  if (reservation.status === "PENDING") {
    return "border-warning/60 bg-warning-soft text-[#5f470f] hover:border-warning";
  }
  return "border-success/35 bg-success-soft text-success hover:border-success";
}

type Lanes = { lane: number; lanes: number };

function assignLanes(items: Reservation[]): Map<string, Lanes> {
  const sorted = [...items].sort((a, b) => a.startMinute - b.startMinute || a.endMinute - b.endMinute);
  const lanesEnd: number[] = [];
  const laneById = new Map<string, number>();
  for (const item of sorted) {
    let lane = lanesEnd.findIndex((end) => end <= item.startMinute);
    if (lane === -1) {
      lane = lanesEnd.length;
      lanesEnd.push(item.endMinute);
    } else {
      lanesEnd[lane] = item.endMinute;
    }
    laneById.set(item.id, lane);
  }
  const lanes = Math.max(1, lanesEnd.length);
  return new Map([...laneById.entries()].map(([id, lane]) => [id, { lane, lanes }]));
}

export function CalendarPage({ initialDate }: { initialDate?: string }) {
  const [view, setView] = useState<View>(DAY_VIEW);
  const [resource, setResource] = useState<Resource>("therapist");
  const [date, setDate] = useState(initialDate ?? todayISO());
  const [includeCancelled, setIncludeCancelled] = useState(false);
  const [data, setData] = useState<CalendarResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Reservation | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [createDate, setCreateDate] = useState(date);
  const [createMinute, setCreateMinute] = useState(9 * 60);

  const range = useMemo(() => {
    if (view === WEEK_VIEW) {
      const start = weekStart(date);
      return { from: start, to: addDays(start, 6) };
    }
    return { from: date, to: date };
  }, [view, date]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        from: range.from,
        to: range.to,
        includeCancelled: includeCancelled ? "true" : "false",
      });
      setData(await apiFetch<CalendarResponse>(`/api/admin/calendar?${params.toString()}`));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [range.from, range.to, includeCancelled]);

  useEffect(() => {
    void load();
  }, [load]);

  const openMinute = data?.settings.openMinute ?? 360;
  const closeMinute = data?.settings.closeMinute ?? 1380;
  const hours = useMemo(() => {
    const list: number[] = [];
    for (let minute = openMinute; minute < closeMinute; minute += 60) list.push(minute);
    return list;
  }, [openMinute, closeMinute]);
  const today = todayISO();
  const currentMinute = nowMinutes();

  function shift(direction: -1 | 1) {
    setDate((current) => addDays(current, view === WEEK_VIEW ? direction * 7 : direction));
  }

  function openCreate(day: string, minute: number) {
    setCreateDate(day);
    setCreateMinute(Math.max(openMinute, Math.min(minute, closeMinute - 30)));
    setCreateOpen(true);
  }

  function handleEmptyClick(event: React.MouseEvent<HTMLDivElement>, day: string) {
    const rect = event.currentTarget.getBoundingClientRect();
    const offset = event.clientY - rect.top;
    const minute = openMinute + Math.floor(offset / HOUR_HEIGHT) * 60;
    openCreate(day, minute);
  }

  const dayColumns = useMemo(() => {
    if (!data) return [];
    if (resource === "therapist") {
      return [
        ...data.therapists.map((therapist) => ({
          id: therapist.id,
          label: therapist.name,
          subtitle: "Terapis",
          reservations: data.reservations.filter((r) => r.therapists.some((t) => t.therapist.id === therapist.id)),
        })),
        {
          id: "unassigned",
          label: "Belum ditugaskan",
          subtitle: "Perlu konfirmasi",
          reservations: data.reservations.filter((r) => r.therapists.length === 0),
        },
      ];
    }
    return [
      ...data.beds.map((bed) => ({
        id: bed.id,
        label: bed.name,
        subtitle: bed.area || "Tempat perawatan",
        reservations: data.reservations.filter((r) => r.bed?.id === bed.id),
      })),
      {
        id: "unassigned",
        label: "Belum ada tempat perawatan",
        subtitle: "Perlu konfirmasi",
        reservations: data.reservations.filter((r) => !r.bed),
      },
    ];
  }, [data, resource]);

  const weekDays = useMemo(() => {
    const start = weekStart(date);
    return Array.from({ length: 7 }, (_, index) => {
      const day = addDays(start, index);
      return {
        date: day,
        reservations: (data?.reservations ?? []).filter((r) => r.date === day),
      };
    });
  }, [data, date]);

  const dayReservations = (data?.reservations ?? []).filter((r) => r.date === date);
  const statsReservations = view === WEEK_VIEW ? (data?.reservations ?? []) : dayReservations;
  const dayStats = {
    total: statsReservations.length,
    pending: statsReservations.filter((r) => r.status === "PENDING").length,
    confirmed: statsReservations.filter((r) => ["CONFIRMED", "RESCHEDULED"].includes(r.status)).length,
    completed: statsReservations.filter((r) => r.status === "COMPLETED").length,
  };

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Operasional"
        title="Kalender"
        description="Jadwal harian & mingguan per terapis/tempat perawatan. Klik blok untuk detail, klik slot kosong untuk reservasi baru."
        actions={
          <Button onClick={() => openCreate(date, 9 * 60)}>
            <Plus className="h-4 w-4" /> Input Reservasi
          </Button>
        }
      />

      <div className="flex flex-wrap items-center gap-2 rounded-md border border-line bg-surface p-2.5">
        <div className="flex items-center gap-1">
          <Button size="icon" variant="secondary" onClick={() => shift(-1)} aria-label="Sebelumnya">
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button size="sm" variant="secondary" onClick={() => setDate(today)}>Hari ini</Button>
          <Button size="icon" variant="secondary" onClick={() => shift(1)} aria-label="Berikutnya">
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>

        <div className="min-w-[190px]">
          <Input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="h-9 py-1 text-[12px]"
            aria-label="Pilih tanggal"
          />
        </div>

        <p className="hidden text-[12px] font-medium text-fg sm:block">
          {view === WEEK_VIEW
            ? `${formatShortDateID(range.from)} – ${formatShortDateID(range.to)}`
            : formatDateID(date)}
        </p>

        <div className="ml-auto flex flex-wrap items-center gap-1">
          <div className="flex rounded-md border border-line bg-bg p-0.5">
            {[
              { id: DAY_VIEW, label: "Harian", icon: Rows3 },
              { id: WEEK_VIEW, label: "Mingguan", icon: CalendarRange },
              { id: LIST_VIEW, label: "Daftar Jadwal", icon: List },
            ].map((option) => (
              <button
                key={option.id}
                type="button"
                onClick={() => setView(option.id as View)}
                className={[
                  "inline-flex h-8 items-center gap-1.5 rounded px-2.5 text-[11px] font-semibold transition-colors",
                  view === option.id ? "bg-surface text-brand shadow-sm" : "text-muted hover:text-fg",
                ].join(" ")}
              >
                <option.icon className="h-3.5 w-3.5" />
                {option.label}
              </button>
            ))}
          </div>

          {view !== LIST_VIEW ? (
            <div className="flex rounded-md border border-line bg-bg p-0.5">
              {[
                { id: "therapist", label: "Terapis" },
                { id: "bed", label: "Tempat perawatan" },
              ].map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setResource(option.id as Resource)}
                  className={[
                    "h-8 rounded px-2.5 text-[11px] font-semibold transition-colors",
                    resource === option.id ? "bg-surface text-brand shadow-sm" : "text-muted hover:text-fg",
                  ].join(" ")}
                >
                  {option.label}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-md border border-line bg-surface px-3 py-2 text-[10px] text-muted">
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm border border-warning/60 bg-warning-soft" /> Menunggu Konfirmasi</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm border border-success/35 bg-success-soft" /> Dikonfirmasi / Dijadwalkan Ulang</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm border border-line bg-[#f1eee8]" /> Layanan Selesai</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm border border-line bg-bg" /> Dibatalkan / Ditolak</span>
        <label className="ml-auto inline-flex cursor-pointer items-center gap-1.5">
          <input
            type="checkbox"
            checked={includeCancelled}
            onChange={(e) => setIncludeCancelled(e.target.checked)}
            className="h-3.5 w-3.5 accent-[#6B4226]"
          />
          Tampilkan batal/tolak
        </label>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          ["Total Reservasi", String(dayStats.total)],
          ["Menunggu Konfirmasi", String(dayStats.pending)],
          ["Dikonfirmasi", String(dayStats.confirmed)],
          ["Layanan Selesai", String(dayStats.completed)],
        ].map(([label, value]) => (
          <div key={label} className="rounded-md border border-line bg-surface px-3 py-2">
            <p className="text-[9px] font-semibold uppercase tracking-wider text-muted">{label}</p>
            <p className="tabular mt-0.5 text-lg font-semibold text-fg">{value}</p>
          </div>
        ))}
      </div>

      {error ? <ErrorState message={error} onRetry={load} /> : null}

      {loading && !data ? (
        <div className="skeleton h-[520px] rounded-md" />
      ) : !data ? null : view === LIST_VIEW ? (
        <AdminCard bodyClassName="px-0 py-0 sm:px-0" title={`Daftar jadwal · ${formatDateID(date)}`}>
          {dayReservations.length === 0 ? (
            <EmptyState
              icon={CalendarRange}
              title="Belum ada reservasi pada tanggal ini"
              description="Gunakan tombol Input Reservasi atau klik slot pada kalender."
            />
          ) : (
            <TableShell>
              <thead>
                <tr>
                  <Th>Waktu</Th>
                  <Th>Pelanggan</Th>
                  <Th>Layanan</Th>
                  <Th>Terapis</Th>
                  <Th>Tempat perawatan</Th>
                  <Th>Status Reservasi &amp; Pembayaran</Th>
                  <Th className="text-right">Total</Th>
                </tr>
              </thead>
              <tbody>
                {dayReservations.map((reservation) => (
                  <tr
                    key={reservation.id}
                    className="cursor-pointer hover:bg-accent-soft/20"
                    onClick={() => setSelected(reservation)}
                  >
                    <Td className="tabular text-[12px] font-semibold text-brand">
                      {minutesToHHMM(reservation.startMinute)}
                      <span className="block text-[10px] font-normal text-muted">{minutesToHHMM(reservation.endMinute)}</span>
                    </Td>
                    <Td>
                      <p className="text-[12px] font-medium text-fg">{reservation.guestName}</p>
                      <p className="text-[10px] text-muted">{reservation.guestPhone} · {reservation.guests} tamu</p>
                    </Td>
                    <Td className="text-[12px]">{reservation.service.name}</Td>
                    <Td className="text-[11px] text-muted">{reservation.therapists.map((t) => t.therapist.name).join(", ") || "—"}</Td>
                    <Td className="text-[11px] text-muted">{reservation.bed?.name ?? "—"}</Td>
                    <Td>
                      <div className="flex flex-col items-start gap-1">
                        <span className="text-[9px] font-semibold uppercase tracking-wider text-muted">Status Reservasi</span>
                        <StatusBadge status={reservation.status} />
                        <span className="mt-0.5 text-[9px] font-semibold uppercase tracking-wider text-muted">Status Pembayaran</span>
                        <PaymentBadge status={reservation.paymentStatus} />
                      </div>
                    </Td>
                    <Td className="tabular text-right text-[12px]">{nominal(reservation.totalAmount)}</Td>
                  </tr>
                ))}
              </tbody>
            </TableShell>
          )}
        </AdminCard>
      ) : view === WEEK_VIEW ? (
        <div className="overflow-hidden rounded-md border border-line bg-surface">
          <div className="overflow-auto">
            <div className="min-w-[980px]">
              <div className="sticky top-0 z-10 grid border-b border-line bg-surface" style={{ gridTemplateColumns: `56px repeat(7, minmax(0,1fr))` }}>
                <div className="border-r border-line px-2 py-2 text-[9px] font-semibold uppercase tracking-wider text-muted">WITA</div>
                {weekDays.map((day) => (
                  <div key={day.date} className={`border-r border-line px-2 py-2 last:border-r-0 ${day.date === today ? "bg-accent-soft/40" : ""}`}>
                    <p className="text-[10px] uppercase tracking-wider text-muted">
                      {new Intl.DateTimeFormat("id-ID", { weekday: "short", timeZone: "UTC" }).format(new Date(`${day.date}T00:00:00Z`))}
                    </p>
                    <p className="text-[12px] font-semibold text-fg">{day.date.slice(8)}/{day.date.slice(5, 7)}</p>
                    <p className="text-[9px] text-muted">{day.reservations.length} reservasi</p>
                  </div>
                ))}
              </div>
              <div className="grid" style={{ gridTemplateColumns: `56px repeat(7, minmax(0,1fr))` }}>
                <div className="border-r border-line">
                  {hours.map((minute) => (
                    <div key={minute} className="relative border-b border-line/60" style={{ height: HOUR_HEIGHT }}>
                      <span className="absolute top-1 right-1.5 text-[9px] tabular text-muted">{minutesToHHMM(minute)}</span>
                    </div>
                  ))}
                </div>
                {weekDays.map((day) => {
                  const lanes = assignLanes(day.reservations);
                  return (
                    <div
                      key={day.date}
                      data-calendar-day={day.date}
                      className={`relative border-r border-line last:border-r-0 ${day.date === today ? "bg-accent-soft/15" : ""}`}
                      onClick={(event) => handleEmptyClick(event, day.date)}
                    >
                      {hours.map((minute) => (
                        <div key={minute} className="border-b border-line/50" style={{ height: HOUR_HEIGHT }} />
                      ))}
                      {day.date === today && currentMinute >= openMinute && currentMinute <= closeMinute ? (
                        <div
                          className="pointer-events-none absolute left-0 right-0 z-20 border-t border-dashed border-danger/60"
                          style={{ top: ((currentMinute - openMinute) / 60) * HOUR_HEIGHT }}
                        />
                      ) : null}
                      {day.reservations.map((reservation) => {
                        const style = blockStyle(reservation, openMinute);
                        const lane = lanes.get(reservation.id) ?? { lane: 0, lanes: 1 };
                        return (
                          <button
                            key={reservation.id}
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              setSelected(reservation);
                            }}
                            className={`absolute overflow-hidden rounded border px-1.5 py-1 text-left text-[9px] leading-tight shadow-sm transition-colors ${blockTone(reservation)}`}
                            style={{
                              top: style.top + 2,
                              height: style.height - 3,
                              left: `calc(${(lane.lane / lane.lanes) * 100}% + 2px)`,
                              width: `calc(${100 / lane.lanes}% - 4px)`,
                            }}
                            title={`${minutesToHHMM(reservation.startMinute)} ${reservation.guestName} · ${reservation.service.name}`}
                          >
                            <span className="block font-bold tabular">{minutesToHHMM(reservation.startMinute)}</span>
                            <span className="block truncate font-semibold">{reservation.guestName}</span>
                            {style.height > 54 ? <span className="block truncate opacity-80">{reservation.service.name}</span> : null}
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="overflow-hidden rounded-md border border-line bg-surface">
          <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
            <p className="text-[12px] font-semibold text-fg">{formatDateID(date)}</p>
            <p className="text-[10px] text-muted">
              {dayReservations.length} reservasi · {dayStats.pending} Menunggu Konfirmasi
            </p>
          </div>
          <div className="overflow-auto" style={{ maxHeight: "calc(100vh - 370px)" }}>
            <div className="flex" style={{ minWidth: Math.max(dayColumns.length * 190 + 56, 640) }}>
              <div className="sticky left-0 z-10 w-14 shrink-0 border-r border-line bg-surface">
                <div className="h-10 border-b border-line bg-bg/60" />
                {hours.map((minute) => (
                  <div key={minute} className="relative border-b border-line/60" style={{ height: HOUR_HEIGHT }}>
                    <span className="absolute top-1 right-1.5 text-[9px] tabular text-muted">{minutesToHHMM(minute)}</span>
                  </div>
                ))}
              </div>
              {dayColumns.length === 0 ? (
                <div className="flex flex-1 items-center justify-center p-10">
                  <EmptyState icon={CalendarRange} title="Belum ada data aktif" description="Tambahkan terapis atau tempat perawatan terlebih dahulu." />
                </div>
              ) : (
                dayColumns.map((column, columnIndex) => {
                  const lanes = assignLanes(column.reservations);
                  return (
                    <div key={column.id} data-calendar-column={column.id} className="min-w-0 flex-1 border-r border-line last:border-r-0">
                      <div className="sticky top-0 z-10 h-10 border-b border-line bg-surface px-2 py-1.5">
                        <p className="truncate text-[11px] font-semibold text-fg">{column.label}</p>
                        <p className="text-[9px] text-muted">{column.subtitle} · {column.reservations.length}</p>
                      </div>
                      <div
                        className="relative"
                        onClick={(event) => handleEmptyClick(event, date)}
                      >
                        {hours.map((minute) => (
                          <div key={minute} className="border-b border-line/50" style={{ height: HOUR_HEIGHT }} />
                        ))}
                        {date === today && currentMinute >= openMinute && currentMinute <= closeMinute ? (
                          <div className="pointer-events-none absolute left-0 right-0 z-20 border-t border-dashed border-danger/60" style={{ top: ((currentMinute - openMinute) / 60) * HOUR_HEIGHT }}>
                            {columnIndex === 0 ? (
                              <span className="absolute -top-2 right-1 rounded bg-danger px-1 text-[8px] font-bold text-white">SEKARANG</span>
                            ) : null}
                          </div>
                        ) : null}
                        {column.reservations.map((reservation) => {
                          const style = blockStyle(reservation, openMinute);
                          const lane = lanes.get(reservation.id) ?? { lane: 0, lanes: 1 };
                          return (
                            <button
                              key={reservation.id}
                              type="button"
                              onClick={(event) => {
                                event.stopPropagation();
                                setSelected(reservation);
                              }}
                              className={`absolute overflow-hidden rounded border px-1.5 py-1 text-left shadow-sm transition-colors ${blockTone(reservation)}`}
                              style={{
                                top: style.top + 2,
                                height: style.height - 3,
                                left: `calc(${(lane.lane / lane.lanes) * 100}% + 2px)`,
                                width: `calc(${100 / lane.lanes}% - 4px)`,
                              }}
                              title={`${minutesToHHMM(reservation.startMinute)} ${reservation.guestName} · ${reservation.service.name}`}
                            >
                              <span className="block text-[10px] font-bold tabular">{minutesToHHMM(reservation.startMinute)}</span>
                              <span className="block truncate text-[10px] font-semibold">{reservation.guestName}</span>
                              {style.height > 48 ? <span className="block truncate text-[9px] opacity-80">{reservation.service.name}</span> : null}
                              {style.height > 78 && reservation.therapists.length > 0 ? (
                                <span className="block truncate text-[9px] opacity-70">{reservation.therapists.map((t) => t.therapist.name.split(" ")[1] ?? t.therapist.name).join(", ")}</span>
                              ) : null}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      <p className="text-[10px] text-muted">
        <Filter className="mr-1 inline h-3 w-3" />
        Reservasi batal/ditolak tidak memblokir jadwal. Klik slot kosong untuk menambah reservasi pada jam tersebut.
      </p>

      <ReservationDetailModal
        reservation={selected}
        open={!!selected}
        onClose={() => setSelected(null)}
        onChanged={(updated) => {
          setSelected(updated);
          void load();
        }}
      />

      <CreateReservationModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        initialDate={createDate}
        initialMinute={createMinute}
        onCreated={(reservation) => {
          setCreateOpen(false);
          setSelected(reservation);
          void load();
        }}
      />
    </div>
  );
}
