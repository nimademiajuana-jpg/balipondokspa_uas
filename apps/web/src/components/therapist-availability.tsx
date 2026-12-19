"use client";

import { useEffect, useState } from "react";
import { ChevronDown, Clock, Users } from "lucide-react";
import { apiFetch, errorMessage } from "@/lib/api-client";
import { cn, formatDateID, minutesToHHMM } from "@/lib/utils";

type AvailabilityRow = {
  id: string;
  name: string;
  schedule: { startMinute: number; endMinute: number } | null;
  timeOff: { startMinute: number | null; endMinute: number | null; reason: string | null } | null;
  booked: { startMinute: number; endMinute: number }[];
  availableRanges: { startMinute: number; endMinute: number }[];
};

export function TherapistAvailability({ date }: { date: string }) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<AvailabilityRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !date) return;
    let active = true;
    setLoading(true);
    setError(null);
    apiFetch<{ therapists: AvailabilityRow[] }>(`/api/therapists/availability?date=${date}`)
      .then((data) => {
        if (active) setRows(data.therapists);
      })
      .catch((err) => {
        if (active) setError(errorMessage(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, date]);

  return (
    <div className="mt-4 rounded-md border border-line bg-surface">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
      >
        <span>
          <span className="block text-[12px] font-semibold text-fg">Ketersediaan terapis</span>
          <span className="mt-0.5 block text-[10px] text-muted">
            Lihat jam terapis yang masih tersedia pada tanggal ini.
          </span>
        </span>
        <ChevronDown className={cn("h-4 w-4 shrink-0 text-muted transition-transform", open ? "rotate-180" : "")} />
      </button>

      {open ? (
        <div className="border-t border-line px-4 py-3">
          <p className="mb-2 text-[10px] text-muted">{formatDateID(date)}</p>
          {loading ? (
            <p className="text-[11px] text-muted">Memeriksa ketersediaan terapis…</p>
          ) : error ? (
            <p className="text-[11px] text-danger">{error}</p>
          ) : rows.length === 0 ? (
            <p className="text-[11px] text-muted">Belum ada terapis aktif.</p>
          ) : (
            <ul className="space-y-2">
              {rows.map((row) => (
                <li key={row.id} className="rounded border border-line bg-bg/40 px-3 py-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="flex items-center gap-1.5 text-[12px] font-semibold text-fg">
                      <Users className="h-3.5 w-3.5 text-brand" /> {row.name}
                    </p>
                    <p className="text-[10px] text-muted">
                      {row.schedule
                        ? `${minutesToHHMM(row.schedule.startMinute)}–${minutesToHHMM(row.schedule.endMinute)}`
                        : "Tidak ada jam kerja"}
                    </p>
                  </div>
                  {row.timeOff ? (
                    <p className="mt-1 text-[10px] font-medium text-danger">
                      Cuti / tidak tersedia{row.timeOff.reason ? ` · ${row.timeOff.reason}` : ""}
                    </p>
                  ) : row.availableRanges.length === 0 ? (
                    <p className="mt-1 text-[10px] text-muted">Tidak ada slot tersisa pada tanggal ini.</p>
                  ) : (
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {row.availableRanges.map((range) => (
                        <span
                          key={`${range.startMinute}-${range.endMinute}`}
                          className="inline-flex items-center gap-1 rounded border border-success/25 bg-success-soft px-1.5 py-0.5 text-[9px] font-medium text-success"
                        >
                          <Clock className="h-2.5 w-2.5" />
                          {minutesToHHMM(range.startMinute)}–{minutesToHHMM(range.endMinute)}
                        </span>
                      ))}
                    </div>
                  )}
                  <p className="mt-1 text-[9px] text-muted">
                    {row.booked.length} waktu sudah dipesan dan tidak ditampilkan sebagai slot tersedia.
                  </p>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-[9px] leading-relaxed text-muted">
            Jadwal ini terhubung dengan reservasi yang sudah dikonfirmasi. Slot terpakai tidak dapat dipesan ulang.
          </p>
        </div>
      ) : null}
    </div>
  );
}
