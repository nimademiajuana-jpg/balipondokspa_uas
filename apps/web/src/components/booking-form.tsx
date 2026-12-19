"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  Clock,
  Loader2,
  ShieldCheck,
  Sparkles,
  UserRound,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { COUNTRY_NAMES } from "@/lib/countries";
import { ApiClientError, apiFetch, errorMessage } from "@/lib/api-client";
import type { AuthUser, Settings, Service } from "@/lib/types";
import { cn, durationLabel, formatDateID, minutesToHHMM, rupiah, serviceDescription, todayISO } from "@/lib/utils";

type SlotResponse = {
  date: string;
  slots: { startMinute: number; available: boolean }[];
};

function nowMinutesWITA() {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Makassar",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date());
  return (
    Number(parts.find((p) => p.type === "hour")?.value ?? 0) * 60 +
    Number(parts.find((p) => p.type === "minute")?.value ?? 0)
  );
}

function nextDays(count: number) {
  const result: string[] = [];
  const [y, m, d] = todayISO().split("-").map(Number);
  for (let index = 0; index < count; index += 1) {
    const date = new Date(Date.UTC(y, m - 1, d));
    date.setUTCDate(date.getUTCDate() + index);
    result.push(date.toISOString().slice(0, 10));
  }
  return result;
}

// Alur reservasi menyederhanakan menjadi 2 tahap:
// 1) Pilih Treatment & Jadwal (layanan + tanggal + jam + tamu + catatan)
// 2) Ringkasan & Konfirmasi (detail pesanan + data pelanggan + estimasi total)
const STEPS = [
  { id: 1, label: "Treatment & Jadwal" },
  { id: 2, label: "Ringkasan & Konfirmasi" },
] as const;

function DetailRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-2 px-4 py-3">
      <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">{label}</span>
      <span className="max-w-[60%] text-right text-sm font-medium text-fg">{children}</span>
    </div>
  );
}

export function BookingForm({
  services,
  settings,
  defaultServiceId,
  user,
}: {
  services: Service[];
  settings: Settings;
  defaultServiceId?: string;
  user: AuthUser | null;
}) {
  const router = useRouter();
  const initialService = services.find((s) => s.id === defaultServiceId) ?? services[0] ?? null;

  const [step, setStep] = useState(1);
  const [category, setCategory] = useState<"ALL" | "SERVICE" | "PACKAGE">("ALL");
  const [serviceId, setServiceId] = useState(initialService?.id ?? "");
  const [date, setDate] = useState(todayISO());
  const [startMinute, setStartMinute] = useState<number | null>(null);
  const [guests, setGuests] = useState(1);
  const [name, setName] = useState(user?.name ?? "");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [nationality, setNationality] = useState(user?.profile?.nationality ?? "");
  const [notes, setNotes] = useState("");
  const [availability, setAvailability] = useState<SlotResponse | null>(null);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [slotError, setSlotError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const service = useMemo(() => services.find((s) => s.id === serviceId) ?? null, [services, serviceId]);
  const now = nowMinutesWITA();
  const quickDates = useMemo(() => nextDays(10), []);
  const filteredServices = services.filter((s) => category === "ALL" || s.category === category);

  useEffect(() => {
    setStartMinute(null);
    if (!serviceId || !date) {
      setAvailability(null);
      return;
    }
    const controller = new AbortController();
    setLoadingSlots(true);
    setSlotError(null);
    apiFetch<SlotResponse>(`/api/availability?date=${date}&serviceId=${encodeURIComponent(serviceId)}`, {
      signal: controller.signal,
    })
      .then((data) => setAvailability(data))
      .catch((error) => {
        if ((error as Error).name === "AbortError") return;
        setSlotError(errorMessage(error));
        setAvailability(null);
      })
      .finally(() => setLoadingSlots(false));
    return () => controller.abort();
  }, [date, serviceId, refreshKey]);

  const slots = availability?.slots ?? [];
  const selectableSlots = slots.filter(
    (slot) => slot.available && !(date === todayISO() && slot.startMinute <= now),
  );
  const morning = selectableSlots.filter((slot) => slot.startMinute < 12 * 60);
  const afternoon = selectableSlots.filter((slot) => slot.startMinute >= 12 * 60 && slot.startMinute < 17 * 60);
  const evening = selectableSlots.filter((slot) => slot.startMinute >= 17 * 60);
  const total = service ? service.price * guests : 0;

  function validateStep(target: number) {
    const errors: Record<string, string> = {};
    if (target > 1) {
      if (!serviceId) errors.serviceId = "Pilih treatment terlebih dahulu.";
      if (!date) errors.date = "Pilih tanggal.";
      if (startMinute === null) errors.startMinute = "Pilih jam reservasi.";
    }
    setFieldErrors((prev) => ({ ...prev, ...errors }));
    if (Object.keys(errors).length > 0) {
      toast.error(Object.values(errors)[0]);
      return false;
    }
    return true;
  }

  function goNext() {
    if (!validateStep(2)) return;
    setStep(2);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setFormError(null);
    if (!validateStep(2) || startMinute === null) return;

    const contactErrors: Record<string, string> = {};
    if (name.trim().length < 2) contactErrors.name = "Nama minimal 2 karakter.";
    if (phone.replace(/\D/g, "").length < 8) contactErrors.phone = "Nomor WhatsApp minimal 8 digit.";
    if (!nationality.trim()) contactErrors.nationality = "Pilih kewarganegaraan.";
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) contactErrors.email = "Format email tidak valid.";
    if (Object.keys(contactErrors).length > 0) {
      setFieldErrors((prev) => ({ ...prev, ...contactErrors }));
      toast.error(Object.values(contactErrors)[0]);
      return;
    }

    setSubmitting(true);
    try {
      const response = await apiFetch<{ reservation: { code: string } }>("/api/reservations", {
        method: "POST",
        body: JSON.stringify({
          name: name.trim(),
          phone: phone.trim(),
          email: email.trim(),
          nationality: nationality.trim(),
          serviceId,
          date,
          startMinute,
          guests,
          notes: notes.trim(),
        }),
      });
      toast.success("Permintaan berhasil dikirim dan menunggu konfirmasi admin.");
      router.push(
        `/reservasi/sukses?code=${encodeURIComponent(response.reservation.code)}&phone=${encodeURIComponent(phone.trim())}`,
      );
    } catch (error) {
      setFormError(errorMessage(error));
      if (error instanceof ApiClientError) {
        const mapped: Record<string, string> = {};
        for (const detail of error.details ?? []) {
          const key = detail.path ?? detail.field;
          if (key) mapped[key.split(".").pop() ?? key] = detail.message;
        }
        setFieldErrors((prev) => ({ ...prev, ...mapped }));
      }
      toast.error(errorMessage(error));
    } finally {
      setSubmitting(false);
    }
  }

  if (services.length === 0) {
    return (
      <div className="rounded-md border border-line bg-surface px-5 py-8 text-sm text-muted">
        Belum ada layanan aktif. Silakan hubungi admin spa.
      </div>
    );
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[1.35fr_0.65fr]">
      <div>
        <ol className="mb-6 flex items-center gap-1 border-b border-line pb-4" aria-label="Langkah reservasi">
          {STEPS.map((item, index) => {
            const active = step === item.id;
            const done = step > item.id;
            return (
              <li key={item.id} className="flex flex-1 items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (item.id < step) setStep(item.id);
                  }}
                  disabled={item.id > step}
                  className={cn(
                    "flex items-center gap-2 text-[11px] font-semibold",
                    active ? "text-brand" : done ? "text-success" : "text-muted",
                    item.id > step ? "cursor-default" : "",
                  )}
                >
                  <span
                    className={cn(
                      "flex h-6 w-6 items-center justify-center rounded-full border text-[10px]",
                      active
                        ? "border-brand bg-brand text-white"
                        : done
                          ? "border-success bg-success-soft text-success"
                          : "border-line bg-surface text-muted",
                    )}
                  >
                    {done ? <Check className="h-3 w-3" /> : item.id}
                  </span>
                  <span className="hidden sm:inline">{item.label}</span>
                </button>
                {index < STEPS.length - 1 ? <span className="h-px flex-1 bg-line" /> : null}
              </li>
            );
          })}
        </ol>

        <form onSubmit={submit}>
          {step === 1 ? (
            <section>
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h2 className="font-serif text-xl text-fg">Pilih treatment & jadwal</h2>
                  <p className="mt-0.5 text-[12px] text-muted">Pilih layanan dan jadwal reservasi Anda dalam satu langkah.</p>
                </div>
                <div className="flex rounded-md border border-line bg-bg p-0.5">
                  {[
                    { id: "ALL", label: "Semua" },
                    { id: "SERVICE", label: "Treatment" },
                    { id: "PACKAGE", label: "Paket" },
                  ].map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setCategory(item.id as typeof category)}
                      className={cn(
                        "rounded px-2.5 py-1.5 text-[11px] font-semibold transition-colors",
                        category === item.id ? "bg-surface text-brand shadow-sm" : "text-muted hover:text-fg",
                      )}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-4 divide-y divide-line rounded-md border border-line bg-surface">
                {filteredServices.map((item) => {
                  const selected = serviceId === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setServiceId(item.id);
                        setStartMinute(null);
                        setFieldErrors({});
                      }}
                      className={cn(
                        "flex w-full items-start gap-3 px-4 py-3 text-left transition-colors first:rounded-t-md last:rounded-b-md",
                        selected ? "bg-accent-soft/40" : "hover:bg-bg/60",
                      )}
                      aria-pressed={selected}
                    >
                      <span
                        className={cn(
                          "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border",
                          selected ? "border-brand bg-brand text-white" : "border-line bg-surface",
                        )}
                      >
                        {selected ? <Check className="h-2.5 w-2.5" /> : null}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[13px] font-semibold text-fg">{item.name}</span>
                          {item.category === "PACKAGE" ? (
                            <span className="rounded border border-accent/30 bg-accent-soft px-1 py-0.5 text-[9px] font-semibold text-brand">Paket</span>
                          ) : null}
                          {item.requiredTherapists > 1 ? (
                            <span className="rounded border border-line bg-bg px-1 py-0.5 text-[9px] text-muted">{item.requiredTherapists} terapis</span>
                          ) : null}
                        </span>
                        <span className="mt-0.5 line-clamp-2 block text-[11px] leading-snug text-muted">{serviceDescription(item)}</span>
                        <span className="mt-1 flex items-center gap-3 text-[10px] text-muted">
                          <span className="inline-flex items-center gap-1"><Clock className="h-3 w-3" />{durationLabel(item.durationMinutes)}</span>
                          <span className="inline-flex items-center gap-1"><Users className="h-3 w-3" />{item.requiredTherapists} terapis</span>
                        </span>
                      </span>
                      <span className="shrink-0 text-right">
                        <span className="tabular block text-[13px] font-semibold text-fg">{rupiah(item.price)}</span>
                        <span className="block text-[9px] text-muted">per orang</span>
                      </span>
                    </button>
                  );
                })}
              </div>
              {fieldErrors.serviceId ? <p className="mt-2 text-xs text-danger">{fieldErrors.serviceId}</p> : null}

              <div className="mt-6 border-t border-line pt-5">
                <h3 className="font-serif text-lg text-fg">Tanggal & waktu</h3>
                <p className="mt-0.5 text-[12px] text-muted">
                  Slot sudah disaring berdasarkan jam kerja, durasi treatment, dan jeda layanan.
                </p>

                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <Field label="Tanggal reservasi" htmlFor="booking-date" required error={fieldErrors.date}>
                    <Select
                      id="booking-date"
                      value={date}
                      onChange={(e) => {
                        setDate(e.target.value);
                        setStartMinute(null);
                      }}
                    >
                      {quickDates.map((day) => (
                        <option key={day} value={day}>{formatDateID(day)}</option>
                      ))}
                    </Select>
                  </Field>
                  <Field
                    label="Jam reservasi"
                    htmlFor="booking-time"
                    required
                    error={fieldErrors.startMinute}
                    hint="Hanya jam yang tersedia yang ditampilkan."
                  >
                    {loadingSlots ? (
                      <div className="flex h-[42px] items-center gap-2 rounded-md border border-line bg-bg/60 px-3 text-sm text-muted">
                        <Loader2 className="h-4 w-4 animate-spin" /> Memeriksa ketersediaan…
                      </div>
                    ) : slotError ? (
                      <div className="flex items-start gap-2 rounded-md border border-danger/25 bg-danger-soft/50 px-3 py-2 text-sm text-danger">
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                        <div>
                          <p>{slotError}</p>
                          <button type="button" onClick={() => setRefreshKey((k) => k + 1)} className="mt-1 underline">Coba lagi</button>
                        </div>
                      </div>
                    ) : selectableSlots.length === 0 ? (
                      <div className="rounded-md border border-warning/30 bg-warning-soft px-3 py-2.5 text-sm text-[#6f5310]">
                        Tidak ada slot tersedia pada tanggal ini. Coba tanggal lain atau hubungi admin.
                      </div>
                    ) : (
                      <Select
                        id="booking-time"
                        value={startMinute === null ? "" : String(startMinute)}
                        onChange={(e) => setStartMinute(e.target.value ? Number(e.target.value) : null)}
                      >
                        <option value="">Pilih jam…</option>
                        {[
                          { label: "Pagi", slots: morning },
                          { label: "Siang", slots: afternoon },
                          { label: "Sore / malam", slots: evening },
                        ]
                          .filter((group) => group.slots.length > 0)
                          .map((group) => (
                            <optgroup key={group.label} label={group.label}>
                              {group.slots.map((slot) => (
                                <option key={slot.startMinute} value={slot.startMinute}>
                                  {minutesToHHMM(slot.startMinute)}–{minutesToHHMM(slot.startMinute + (service?.durationMinutes ?? 60))} WITA
                                </option>
                              ))}
                            </optgroup>
                          ))}
                      </Select>
                    )}
                  </Field>
                </div>
                <p className="mt-2 text-[10px] leading-relaxed text-muted">
                  Slot yang tidak tampil sudah terisi, di luar jam operasional, atau waktunya sudah lewat.
                </p>

                <div className="mt-4">
                  <Field label="Jumlah tamu" htmlFor="guests" hint="Maksimal 10 orang per permintaan.">
                    <Select id="guests" value={guests} onChange={(e) => setGuests(Number(e.target.value))}>
                      {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                        <option key={n} value={n}>{n} orang</option>
                      ))}
                    </Select>
                  </Field>
                </div>

                <div className="mt-4">
                  <Field label="Catatan tambahan (opsional)" htmlFor="notes">
                    <Textarea id="notes" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} placeholder="Mis. preferensi tekanan, alergi minyak, atau kebutuhan khusus." />
                  </Field>
                </div>
              </div>

              <div className="mt-5 flex justify-end">
                <Button type="button" size="lg" onClick={goNext}>
                  Lanjut ke Ringkasan <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            </section>
          ) : null}

          {step === 2 ? (
            <section>
              <h2 className="font-serif text-xl text-fg">Ringkasan & konfirmasi</h2>
              <p className="mt-0.5 text-[12px] text-muted">
                Periksa kembali detail pesanan dan informasi pelanggan sebelum mengirim permintaan.
              </p>

              <div className="mt-4 overflow-hidden rounded-md border border-line bg-surface">
                <p className="border-b border-line bg-bg/60 px-4 py-2.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-muted">
                  Detail pesanan
                </p>
                <div className="divide-y divide-line">
                  <DetailRow label="Treatment">
                    <span>
                      <span className="block">{service?.name ?? "—"}</span>
                      {service ? (
                        <span className="mt-0.5 block text-[11px] font-normal text-muted">{serviceDescription(service)}</span>
                      ) : null}
                    </span>
                  </DetailRow>
                  <DetailRow label="Tanggal">{date ? formatDateID(date) : "—"}</DetailRow>
                  <DetailRow label="Jam">
                    {startMinute !== null && service
                      ? `${minutesToHHMM(startMinute)}–${minutesToHHMM(startMinute + service.durationMinutes)} WITA`
                      : "—"}
                  </DetailRow>
                  <DetailRow label="Durasi">{service ? durationLabel(service.durationMinutes) : "—"}</DetailRow>
                  <DetailRow label="Tamu">{guests} orang</DetailRow>
                  <DetailRow label="Catatan">{notes.trim() ? notes.trim() : "—"}</DetailRow>
                </div>
                <div className="flex flex-wrap items-end justify-between gap-2 border-t border-line bg-bg/40 px-4 py-3">
                  <div>
                    <p className="text-sm text-muted">Estimasi total</p>
                    {service ? (
                      <p className="mt-0.5 text-[11px] text-muted">{rupiah(service.price)} × {guests} orang · Dibayar di lokasi</p>
                    ) : null}
                  </div>
                  <p className="tabular font-serif text-2xl font-bold text-fg">{rupiah(total)}</p>
                </div>
              </div>

              <div className="mt-5">
                <p className="text-[10px] font-semibold uppercase tracking-[0.04em] text-muted">Informasi pelanggan</p>
                <div className="mt-2 grid gap-4 sm:grid-cols-2">
                  <Field
                    label="Nama lengkap"
                    htmlFor="name"
                    required
                    error={fieldErrors.name}
                    hint={user ? "Mengikuti nama akun member. Ubah melalui halaman akun." : undefined}
                  >
                    <Input
                      id="name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Nama sesuai pemesan"
                      autoComplete="name"
                      readOnly={!!user}
                      className={user ? "bg-bg/70 text-muted" : ""}
                      required
                    />
                  </Field>
                  <Field label="No. telepon / WhatsApp" htmlFor="phone" required error={fieldErrors.phone} hint="Dipakai untuk melacak dan mengonfirmasi reservasi.">
                    <Input id="phone" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="08xx / +62…" inputMode="tel" autoComplete="tel" required />
                  </Field>
                  <Field label="Email (opsional)" htmlFor="email" error={fieldErrors.email}>
                    <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nama@email.com" autoComplete="email" />
                  </Field>
                  <Field label="Kewarganegaraan" htmlFor="nationality" required error={fieldErrors.nationality}>
                    <Select id="nationality" value={nationality} onChange={(e) => setNationality(e.target.value)} required>
                      <option value="">Pilih negara</option>
                      {COUNTRY_NAMES.map((country) => (
                        <option key={country} value={country}>{country}</option>
                      ))}
                    </Select>
                  </Field>
                </div>
              </div>

              {user ? (
                <p className="mt-3 flex items-center gap-1.5 text-[11px] text-muted">
                  <UserRound className="h-3.5 w-3.5" />
                  Nama dan kewarganegaraan dapat diperbarui di{" "}
                  <Link href="/akun" className="font-semibold text-brand hover:underline">halaman akun</Link>.
                </p>
              ) : (
                <p className="mt-3 flex items-center gap-1.5 text-[11px] text-muted">
                  <UserRound className="h-3.5 w-3.5" />
                  Punya akun?{" "}
                  <Link href="/masuk?next=/reservasi" className="font-semibold text-brand hover:underline">Masuk</Link>{" "}
                  agar reservasi tersimpan di riwayat. Tetap bisa lanjut sebagai tamu.
                </p>
              )}

              {formError ? (
                <div role="alert" className="mt-4 rounded-md border border-danger/25 bg-danger-soft/50 px-3 py-2 text-[12px] text-danger">{formError}</div>
              ) : null}

              <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
                <Button type="button" variant="secondary" onClick={() => setStep(1)}>
                  <ArrowLeft className="h-4 w-4" /> Kembali
                </Button>
                <Button type="submit" size="lg" loading={submitting}>
                  {submitting ? "Mengirim…" : "Kirim Permintaan Reservasi"}
                </Button>
              </div>
            </section>
          ) : null}
        </form>
      </div>

      <aside className="lg:sticky lg:top-24 lg:self-start">
        <div className="overflow-hidden rounded-lg border border-line bg-surface">
          <div className="bali-pattern border-b border-line bg-accent-soft/40 px-5 py-4">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-brand">Ringkasan</p>
            <p className="mt-0.5 font-serif text-lg text-fg">{service?.name ?? "Pilih treatment"}</p>
          </div>
          <div className="space-y-3 px-5 py-4 text-sm">
            <div className="flex justify-between gap-4">
              <span className="text-muted">Tanggal</span>
              <span className="text-right font-medium text-fg">{date ? formatDateID(date) : "—"}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-muted">Jam</span>
              <span className="text-right font-medium text-fg">
                {startMinute !== null && service
                  ? `${minutesToHHMM(startMinute)}–${minutesToHHMM(startMinute + service.durationMinutes)}`
                  : "Belum dipilih"}
              </span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-muted">Tamu</span>
              <span className="text-right font-medium text-fg">{guests} orang</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-muted">Durasi</span>
              <span className="text-right font-medium text-fg">{service ? durationLabel(service.durationMinutes) : "—"}</span>
            </div>
            {service ? (
              <div className="flex justify-between gap-4 text-[11px] text-muted">
                <span>{rupiah(service.price)} × {guests}</span>
                <span className="tabular">{rupiah(total)}</span>
              </div>
            ) : null}
          </div>
          <div className="border-t border-line px-5 py-4">
            <div className="flex items-end justify-between">
              <span className="text-sm text-muted">Estimasi total</span>
              <span className="tabular font-serif text-2xl font-bold text-fg">{rupiah(total)}</span>
            </div>
            <p className="mt-1 text-[10px] text-muted">Dibayar di lokasi. Tidak ada pembayaran online.</p>
          </div>
          <div className="space-y-2.5 border-t border-line bg-bg/40 px-5 py-4">
            <p className="flex items-start gap-1.5 text-[10px] leading-relaxed text-muted">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" />
              Status awal Menunggu Konfirmasi. Admin menetapkan terapis dan tempat perawatan.
            </p>
            <p className="flex items-start gap-1.5 text-[10px] leading-relaxed text-muted">
              <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
              Pelanggan tidak memilih terapis; ketersediaan diperiksa admin.
            </p>
            <p className="flex items-start gap-1.5 text-[10px] leading-relaxed text-muted">
              <CalendarDays className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand" />
              Jam operasional {minutesToHHMM(settings.openMinute)}–{minutesToHHMM(settings.closeMinute)} WITA.
            </p>
          </div>
        </div>
        {settings.cancellationCutoffHours == null ? (
          <p className="mt-3 rounded-md border border-line bg-bg px-3 py-2 text-[10px] leading-relaxed text-muted">
            Untuk perubahan atau pembatalan, hubungi admin.
          </p>
        ) : null}
      </aside>
    </div>
  );
}
