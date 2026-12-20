"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CalendarOff,
  ChevronLeft,
  ChevronRight,
  Clock,
  Plus,
  Trash2,
  UserRound,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/input";
import { ConfirmDialog, Modal } from "@/components/ui/dialog";
import { EmptyState, ErrorState, PageHeader } from "@/components/ui/feedback";
import { Badge, PaymentBadge, StatusBadge } from "@/components/ui/status-badge";
import { AdminCard, TableShell, Td, Th } from "@/components/admin/ui";
import { apiFetch, errorMessage } from "@/lib/api-client";
import type { Therapist } from "@/lib/types";
import { DAYS } from "@/lib/status";
import { addDays, formatShortDateID, hhmmToMinutes, minutesToHHMM, relativeDate, todayISO } from "@/lib/utils";

type ScheduleDraft = Record<number, { enabled: boolean; start: string; end: string }>;

function emptySchedule(): ScheduleDraft {
  return Object.fromEntries(
    [1, 2, 3, 4, 5, 6, 0].map((day) => [day, { enabled: true, start: "08:00", end: "20:00" }]),
  );
}

function scheduleSummary(therapist: Therapist) {
  if (!therapist.schedules.length) return "Belum diatur";
  const ranges = new Map<string, number[]>();
  for (const s of therapist.schedules) {
    const key = `${minutesToHHMM(s.startMinute)}–${minutesToHHMM(s.endMinute)}`;
    ranges.set(key, [...(ranges.get(key) ?? []), s.dayOfWeek]);
  }
  return [...ranges.entries()]
    .map(([range, days]) => `${days.length === 7 ? "Setiap hari" : days.map((d) => DAYS.find((x) => x.value === d)?.label.slice(0, 3)).join(", ")} · ${range}`)
    .join(" · ");
}

type BoardData = {
  date: string;
  therapists: {
    id: string;
    name: string;
    schedule: { startMinute: number; endMinute: number } | null;
    timeOff: { reason: string | null; startMinute: number | null; endMinute: number | null } | null;
    assignments: { id: string; code: string; guestName: string; startMinute: number; endMinute: number; status: string; paymentStatus: string; service: { name: string } }[];
  }[];
};

function freeRanges(
  schedule: { startMinute: number; endMinute: number } | null,
  assignments: { startMinute: number; endMinute: number }[],
  timeOff: { startMinute: number | null; endMinute: number | null } | null,
) {
  if (!schedule) return [];
  const buffer = 15;
  const blocked = assignments.map((a) => ({
    startMinute: Math.max(schedule.startMinute, a.startMinute - buffer),
    endMinute: Math.min(schedule.endMinute, a.endMinute + buffer),
  }));
  if (timeOff) {
    blocked.push({
      startMinute: timeOff.startMinute ?? schedule.startMinute,
      endMinute: timeOff.endMinute ?? schedule.endMinute,
    });
  }
  blocked.sort((a, b) => a.startMinute - b.startMinute);
  const ranges: { startMinute: number; endMinute: number }[] = [];
  let cursor = schedule.startMinute;
  for (const block of blocked) {
    if (block.startMinute > cursor) {
      ranges.push({ startMinute: cursor, endMinute: Math.min(block.startMinute, schedule.endMinute) });
    }
    cursor = Math.max(cursor, block.endMinute);
  }
  if (cursor < schedule.endMinute) {
    ranges.push({ startMinute: cursor, endMinute: schedule.endMinute });
  }
  return ranges.filter((range) => range.endMinute - range.startMinute >= 30);
}

export function TherapistsPage() {
  const [therapists, setTherapists] = useState<Therapist[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Therapist | null>(null);
  const [creating, setCreating] = useState(false);
  const [deactivate, setDeactivate] = useState<Therapist | null>(null);
  const [timeOffFor, setTimeOffFor] = useState<Therapist | null>(null);
  const [boardDate, setBoardDate] = useState(todayISO());
  const [board, setBoard] = useState<BoardData | null>(null);
  const [boardLoading, setBoardLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<{ therapists: Therapist[] }>("/api/admin/therapists");
      setTherapists(data.therapists);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadBoard = useCallback(async (date: string) => {
    setBoardLoading(true);
    try {
      setBoard(await apiFetch<BoardData>(`/api/admin/therapists/board?date=${date}`));
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBoardLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => { void loadBoard(boardDate); }, [loadBoard, boardDate]);

  async function deactivateTherapist() {
    if (!deactivate) return;
    try {
      await apiFetch(`/api/admin/therapists/${deactivate.id}`, { method: "DELETE" });
      toast.success("Terapis dinonaktifkan.");
      setDeactivate(null);
      await load();
      await loadBoard(boardDate);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Master data"
        title="Terapis & jadwal"
        description="Kelola data terapis, jam kerja mingguan, cuti, dan pantau penugasan harian."
        actions={<Button onClick={() => setCreating(true)}><Plus className="h-4 w-4" /> Tambah terapis</Button>}
      />

      <AdminCard
        title={`Daftar terapis (${therapists.length})`}
        description="Tidak ada akun login untuk terapis; data dikelola admin."
        bodyClassName="px-0 py-0 sm:px-0"
      >
        {error ? <div className="p-4"><ErrorState message={error} onRetry={load} /></div> : null}
        {loading ? (
          <div className="space-y-2 p-4">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="skeleton h-12 rounded" />)}</div>
        ) : therapists.length === 0 ? (
          <EmptyState icon={Users} title="Belum ada terapis" description="Tambahkan terapis pertama untuk mulai menugaskan reservasi." action={<Button onClick={() => setCreating(true)}>Tambah terapis</Button>} />
        ) : (
          <TableShell>
            <thead>
              <tr>
                <Th>Nama</Th>
                <Th>Jam kerja</Th>
                <Th>Status</Th>
                <Th>Penugasan hari ini</Th>
                <Th>Cuti berikutnya</Th>
                <Th className="text-right">Aksi</Th>
              </tr>
            </thead>
            <tbody>
              {therapists.map((therapist) => (
                <tr key={therapist.id} className={therapist.isActive ? "" : "bg-bg/50 text-muted"}>
                  <Td>
                    <p className="font-medium text-fg">{therapist.name}</p>
                    <p className="mt-0.5 text-[11px] text-muted">{therapist.phone || "—"}</p>
                  </Td>
                  <Td className="max-w-[260px] text-[12px] text-muted">{scheduleSummary(therapist)}</Td>
                  <Td>
                    <Badge tone={therapist.isActive ? "success" : "neutral"}>
                      {therapist.isActive ? "Aktif / tersedia" : "Nonaktif"}
                    </Badge>
                  </Td>
                  <Td>
                    {therapist.assignments && therapist.assignments.length > 0 ? (
                      <div className="space-y-0.5">
                        {therapist.assignments.map((a) => (
                          <div key={a.reservation.id} className="space-y-1 border-b border-line/60 pb-1.5 last:border-0 last:pb-0">
                            <p className="text-[11px] text-fg">
                              <span className="tabular font-semibold text-brand">{minutesToHHMM(a.reservation.startMinute)}</span>{" "}
                              {a.reservation.service.name}
                            </p>
                            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
                              <span className="text-[9px] font-semibold uppercase tracking-wider text-muted">Status Reservasi</span>
                              <StatusBadge status={a.reservation.status} />
                              <span className="ml-1 text-[9px] font-semibold uppercase tracking-wider text-muted">Status Pembayaran</span>
                              <PaymentBadge status={a.reservation.paymentStatus} />
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <span className="text-[11px] text-muted">Belum ada penugasan</span>
                    )}
                  </Td>
                  <Td>
                    {therapist.timeOffs && therapist.timeOffs.length > 0 ? (
                      <div className="space-y-0.5 text-[11px]">
                        {therapist.timeOffs.slice(0, 2).map((t) => (
                          <p key={t.id} className="text-muted">
                            {formatShortDateID(t.date)}
                            {t.startMinute != null ? ` · ${minutesToHHMM(t.startMinute)}–${minutesToHHMM(t.endMinute ?? 0)}` : " · sehari"}
                          </p>
                        ))}
                      </div>
                    ) : (
                      <span className="text-[11px] text-muted">—</span>
                    )}
                  </Td>
                  <Td className="text-right">
                    <div className="flex justify-end gap-1">
                      <Button size="sm" variant="secondary" onClick={() => setEditing(therapist)}>Edit</Button>
                      <Button size="sm" variant="ghost" onClick={() => setTimeOffFor(therapist)} title="Tambah cuti" aria-label={`Tambah cuti ${therapist.name}`}>
                        <CalendarOff className="h-3.5 w-3.5" />
                      </Button>
                      {therapist.isActive ? (
                        <Button size="sm" variant="dangerGhost" onClick={() => setDeactivate(therapist)} title="Nonaktifkan">
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={async () => {
                            try {
                              await apiFetch(`/api/admin/therapists/${therapist.id}`, {
                                method: "PATCH",
                                body: JSON.stringify({ isActive: true }),
                              });
                              toast.success("Terapis diaktifkan kembali.");
                              await load();
                            } catch (err) {
                              toast.error(errorMessage(err));
                            }
                          }}
                        >
                          Aktifkan
                        </Button>
                      )}
                    </div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </TableShell>
        )}
      </AdminCard>

      <AdminCard
        title="Jadwal harian terapis"
        description="Penugasan aktif berdasarkan tanggal"
        action={
          <div className="flex items-center gap-1">
            <Button size="icon" variant="secondary" onClick={() => setBoardDate((d) => addDays(d, -1))} aria-label="Hari sebelumnya">
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Input type="date" value={boardDate} onChange={(e) => setBoardDate(e.target.value)} className="h-9 w-[155px] py-1 text-[12px]" />
            <Button size="icon" variant="secondary" onClick={() => setBoardDate((d) => addDays(d, 1))} aria-label="Hari berikutnya">
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        }
      >
        <p className="mb-3 text-[11px] text-muted">{relativeDate(boardDate)} · {formatShortDateID(boardDate)}</p>
        {boardLoading ? (
          <div className="grid gap-3 md:grid-cols-2">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="skeleton h-28 rounded" />)}</div>
        ) : !board || board.therapists.length === 0 ? (
          <EmptyState icon={Users} title="Tidak ada terapis aktif" />
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {board.therapists.map((therapist) => (
              <div key={therapist.id} className="rounded-md border border-line p-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="flex items-center gap-1.5 text-[13px] font-semibold text-fg">
                      <UserRound className="h-3.5 w-3.5 text-brand" /> {therapist.name}
                    </p>
                    <p className="mt-1 flex items-center gap-1.5 text-[11px] text-muted">
                      <Clock className="h-3 w-3" />
                      {therapist.schedule ? `${minutesToHHMM(therapist.schedule.startMinute)}–${minutesToHHMM(therapist.schedule.endMinute)}` : "Tidak ada jam kerja"}
                    </p>
                  </div>
                  {therapist.timeOff ? <Badge tone="danger">Cuti</Badge> : null}
                </div>
                <div className="mt-3 space-y-1.5">
                  {therapist.assignments.length === 0 ? (
                    <p className="rounded border border-dashed border-line px-2.5 py-2 text-[11px] text-muted">Belum ada penugasan</p>
                  ) : (
                    therapist.assignments.map((assignment) => (
                      <div key={assignment.id} className="rounded border border-line bg-bg/50 px-2.5 py-1.5">
                        <div className="flex items-center gap-2">
                          <span className="tabular text-[11px] font-semibold text-brand">{minutesToHHMM(assignment.startMinute)}</span>
                          <span className="min-w-0 flex-1 truncate text-[11px] text-fg">{assignment.service.name}</span>
                          <span className="shrink-0 text-[10px] text-muted">{assignment.code}</span>
                        </div>
                        {assignment.paymentStatus ? (
                          <div className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-1">
                            <span className="text-[9px] font-semibold uppercase tracking-wider text-muted">Status Reservasi</span>
                            <StatusBadge status={assignment.status} />
                            <span className="ml-1 text-[9px] font-semibold uppercase tracking-wider text-muted">Status Pembayaran</span>
                            <PaymentBadge status={assignment.paymentStatus} />
                          </div>
                        ) : null}
                      </div>
                    ))
                  )}
                </div>
                <div className="mt-2 border-t border-line pt-2">
                  <p className="text-[9px] font-semibold uppercase tracking-wider text-muted">Slot tersedia</p>
                  {(() => {
                    const ranges = freeRanges(
                      therapist.schedule,
                      therapist.assignments.map((a) => ({
                        startMinute: a.startMinute,
                        endMinute: a.endMinute,
                      })),
                      therapist.timeOff,
                    );
                    return ranges.length > 0 ? (
                      <div className="mt-1 flex flex-wrap gap-1">
                        {ranges.map((range) => (
                          <span
                            key={`${range.startMinute}-${range.endMinute}`}
                            className="rounded border border-success/25 bg-success-soft px-1.5 py-0.5 text-[9px] font-medium text-success"
                          >
                            {minutesToHHMM(range.startMinute)}–{minutesToHHMM(range.endMinute)}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="mt-1 text-[10px] text-muted">Tidak ada slot tersisa pada tanggal ini.</p>
                    );
                  })()}
                </div>
              </div>
            ))}
          </div>
        )}
      </AdminCard>

      <TherapistModal
        open={creating || !!editing}
        therapist={editing}
        onClose={() => { setCreating(false); setEditing(null); }}
        onSaved={async () => { setCreating(false); setEditing(null); await load(); await loadBoard(boardDate); }}
      />

      <TimeOffModal
        therapist={timeOffFor}
        onClose={() => setTimeOffFor(null)}
        onSaved={async () => { setTimeOffFor(null); await load(); await loadBoard(boardDate); }}
      />

      <ConfirmDialog
        open={!!deactivate}
        onOpenChange={(open) => !open && setDeactivate(null)}
        title="Nonaktifkan terapis?"
        description={`${deactivate?.name ?? "Terapis"} tidak akan muncul pada pilihan penugasan baru. Riwayat penugasan tetap tersimpan.`}
        confirmLabel="Nonaktifkan"
        onConfirm={deactivateTherapist}
      />
    </div>
  );
}

function TherapistModal({
  open,
  therapist,
  onClose,
  onSaved,
}: {
  open: boolean;
  therapist: Therapist | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [schedule, setSchedule] = useState<ScheduleDraft>(emptySchedule());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (therapist) {
      setName(therapist.name);
      setPhone(therapist.phone ?? "");
      setNotes(therapist.notes ?? "");
      setIsActive(therapist.isActive);
      const draft = emptySchedule();
      for (const day of [0, 1, 2, 3, 4, 5, 6]) {
        const existing = therapist.schedules.find((s) => s.dayOfWeek === day);
        draft[day] = existing
          ? { enabled: true, start: minutesToHHMM(existing.startMinute), end: minutesToHHMM(existing.endMinute) }
          : { enabled: false, start: "08:00", end: "20:00" };
      }
      setSchedule(draft);
    } else {
      setName("");
      setPhone("");
      setNotes("");
      setIsActive(true);
      setSchedule(emptySchedule());
    }
  }, [open, therapist]);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    const schedules = Object.entries(schedule)
      .filter(([, value]) => value.enabled)
      .map(([day, value]) => ({
        dayOfWeek: Number(day),
        startMinute: hhmmToMinutes(value.start),
        endMinute: hhmmToMinutes(value.end),
      }));
    if (schedules.length === 0) {
      setError("Aktifkan minimal satu hari kerja.");
      return;
    }
    if (schedules.some((s) => s.endMinute <= s.startMinute)) {
      setError("Jam selesai harus setelah jam mulai pada setiap hari.");
      return;
    }
    setSaving(true);
    try {
      if (therapist) {
        await apiFetch(`/api/admin/therapists/${therapist.id}`, {
          method: "PATCH",
          body: JSON.stringify({ name, phone, notes, isActive, schedules }),
        });
        toast.success("Data terapis diperbarui.");
      } else {
        await apiFetch("/api/admin/therapists", {
          method: "POST",
          body: JSON.stringify({ name, phone, notes, isActive, schedules }),
        });
        toast.success("Terapis ditambahkan.");
      }
      onSaved();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onOpenChange={(value) => !value && onClose()}
      title={therapist ? "Edit terapis" : "Tambah terapis"}
      description="Jam kerja dipakai untuk memeriksa ketersediaan saat konfirmasi."
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Batal</Button>
          <Button type="submit" form="therapist-form" loading={saving}>Simpan</Button>
        </>
      }
    >
      <form id="therapist-form" onSubmit={save} className="space-y-4">
        {error ? <div role="alert" className="rounded-md border border-danger/25 bg-danger-soft/60 px-3 py-2 text-[12px] text-danger">{error}</div> : null}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Nama terapis" htmlFor="t-name" required>
            <Input id="t-name" value={name} onChange={(e) => setName(e.target.value)} required />
          </Field>
          <Field label="No. telepon (opsional)" htmlFor="t-phone">
            <Input id="t-phone" value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" />
          </Field>
        </div>
        <Field label="Catatan (opsional)" htmlFor="t-notes">
          <Textarea id="t-notes" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={240} className="min-h-16" />
        </Field>
        <Checkbox label="Terapis aktif" description="Nonaktifkan sementara tanpa menghapus riwayat." checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />

        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.04em] text-muted">Jam kerja mingguan</p>
          <div className="mt-2 overflow-hidden rounded-md border border-line">
            {[1, 2, 3, 4, 5, 6, 0].map((day) => (
              <div key={day} className="grid grid-cols-[110px_1fr_1fr] items-center gap-2 border-b border-line px-3 py-2 last:border-0">
                <label className="flex items-center gap-2 text-[12px] font-medium text-fg">
                  <input
                    type="checkbox"
                    className="h-3.5 w-3.5 accent-[#6B4226]"
                    checked={schedule[day]?.enabled ?? false}
                    onChange={(e) =>
                      setSchedule((prev) => ({ ...prev, [day]: { ...prev[day], enabled: e.target.checked } }))
                    }
                  />
                  {DAYS.find((d) => d.value === day)?.label}
                </label>
                <Input
                  type="time"
                  step={900}
                  value={schedule[day]?.start ?? "08:00"}
                  disabled={!schedule[day]?.enabled}
                  onChange={(e) => setSchedule((prev) => ({ ...prev, [day]: { ...prev[day], start: e.target.value } }))}
                  aria-label={`Jam mulai ${DAYS.find((d) => d.value === day)?.label}`}
                  className="h-9 py-1"
                />
                <Input
                  type="time"
                  step={900}
                  value={schedule[day]?.end ?? "20:00"}
                  disabled={!schedule[day]?.enabled}
                  onChange={(e) => setSchedule((prev) => ({ ...prev, [day]: { ...prev[day], end: e.target.value } }))}
                  aria-label={`Jam selesai ${DAYS.find((d) => d.value === day)?.label}`}
                  className="h-9 py-1"
                />
              </div>
            ))}
          </div>
          <p className="mt-1.5 text-[11px] text-muted">Satu blok per hari. Untuk cuti atau jam tidak tersedia pada tanggal tertentu, gunakan tombol cuti.</p>
        </div>
      </form>
    </Modal>
  );
}

function TimeOffModal({
  therapist,
  onClose,
  onSaved,
}: {
  therapist: Therapist | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [date, setDate] = useState(todayISO());
  const [fullDay, setFullDay] = useState(true);
  const [start, setStart] = useState("08:00");
  const [end, setEnd] = useState("12:00");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (therapist) {
      setDate(todayISO());
      setFullDay(true);
      setReason("");
      setError(null);
    }
  }, [therapist]);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!therapist) return;
    setSaving(true);
    setError(null);
    try {
      await apiFetch(`/api/admin/therapists/${therapist.id}/time-off`, {
        method: "POST",
        body: JSON.stringify({
          date,
          startMinute: fullDay ? null : hhmmToMinutes(start),
          endMinute: fullDay ? null : hhmmToMinutes(end),
          reason,
        }),
      });
      toast.success("Cuti / ketidakhadiran dicatat.");
      onSaved();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={!!therapist}
      onOpenChange={(value) => !value && onClose()}
      title="Catat cuti / tidak tersedia"
      description={therapist ? therapist.name : undefined}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Batal</Button>
          <Button type="submit" form="timeoff-form" loading={saving}>Simpan</Button>
        </>
      }
    >
      <form id="timeoff-form" onSubmit={save} className="space-y-3">
        {error ? <div role="alert" className="rounded-md border border-danger/25 bg-danger-soft/60 px-3 py-2 text-[12px] text-danger">{error}</div> : null}
        <Field label="Tanggal" htmlFor="to-date" required>
          <Input id="to-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        </Field>
        <Checkbox label="Sehari penuh" checked={fullDay} onChange={(e) => setFullDay(e.target.checked)} />
        {!fullDay ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Jam mulai" htmlFor="to-start">
              <Input id="to-start" type="time" step={900} value={start} onChange={(e) => setStart(e.target.value)} />
            </Field>
            <Field label="Jam selesai" htmlFor="to-end">
              <Input id="to-end" type="time" step={900} value={end} onChange={(e) => setEnd(e.target.value)} />
            </Field>
          </div>
        ) : null}
        <Field label="Keterangan (opsional)" htmlFor="to-reason">
          <Input id="to-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Mis. cuti keluarga" />
        </Field>
      </form>
    </Modal>
  );
}
