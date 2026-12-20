"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  Clock,
  KeyRound,
  MapPin,
  ReceiptText,
  UserRound,
  Users,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/input";
import { ConfirmDialog, Modal } from "@/components/ui/dialog";
import { EmptyState, ErrorState, PageHeader } from "@/components/ui/feedback";
import { CustomerStatusBadge, PaymentBadge } from "@/components/ui/status-badge";
import { apiFetch, errorMessage } from "@/lib/api-client";
import { isDemoMode } from "@/lib/demo-mode";
import type { AuthUser, Reservation } from "@/lib/types";
import { COUNTRY_NAMES } from "@/lib/countries";
import { formatDateID, formatDateTimeID, minutesToHHMM, rupiah, todayISO } from "@/lib/utils";

const TABS = [
  { id: "reservations", label: "Reservasi" },
  { id: "profile", label: "Profil" },
] as const;

function nowMinutes() {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Makassar",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date());
  return Number(parts.find((p) => p.type === "hour")?.value ?? 0) * 60 + Number(parts.find((p) => p.type === "minute")?.value ?? 0);
}

export function AccountView({
  user,
  initialReservations,
}: {
  user: AuthUser;
  initialReservations: Reservation[];
}) {
  const router = useRouter();
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("reservations");
  const [reservations, setReservations] = useState(initialReservations);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Reservation | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Reservation | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelling, setCancelling] = useState(false);

  const [name, setName] = useState(user.name);
  const [phone, setPhone] = useState(user.phone ?? "");
  const [nationality, setNationality] = useState(user.profile?.nationality ?? "");
  const [dob, setDob] = useState(user.profile?.dateOfBirth ?? "");
  const [gender, setGender] = useState(user.profile?.gender ?? "");
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [changingPassword, setChangingPassword] = useState(false);

  const summary = useMemo(() => {
    const today = todayISO();
    const upcoming = reservations.filter(
      (r) => r.date >= today && ["PENDING", "CONFIRMED", "RESCHEDULED"].includes(r.status),
    ).length;
    const completed = reservations.filter((r) => r.status === "COMPLETED").length;
    return { upcoming, completed };
  }, [reservations]);

  async function reload() {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<{ reservations: Reservation[] }>("/api/my/reservations");
      setReservations(data.reservations);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    // Data demo disimpan di localStorage, jadi muat ulang setelah hidrasi.
    if (isDemoMode()) void reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function canCancel(reservation: Reservation) {
    if (!["PENDING", "CONFIRMED", "RESCHEDULED"].includes(reservation.status)) return false;
    if (reservation.paymentStatus === "PAID") return false;
    const today = todayISO();
    if (reservation.date < today) return false;
    if (reservation.date === today && reservation.startMinute <= nowMinutes()) return false;
    return true;
  }

  async function doCancel() {
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      await apiFetch(`/api/my/reservations/${cancelTarget.id}/cancel`, {
        method: "POST",
        body: JSON.stringify({ reason: cancelReason }),
      });
      toast.success("Reservasi dibatalkan.");
      setCancelTarget(null);
      setCancelReason("");
      setSelected(null);
      await reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setCancelling(false);
    }
  }

  async function saveProfile(event: React.FormEvent) {
    event.preventDefault();
    setSavingProfile(true);
    try {
      await apiFetch("/api/auth/profile", {
        method: "PATCH",
        body: JSON.stringify({ name, phone, nationality, dateOfBirth: dob, gender }),
      });
      toast.success("Profil diperbarui.");
      router.refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSavingProfile(false);
    }
  }

  async function changePassword(event: React.FormEvent) {
    event.preventDefault();
    if (newPassword !== confirmPassword) {
      toast.error("Konfirmasi password belum cocok.");
      return;
    }
    setChangingPassword(true);
    try {
      await apiFetch("/api/auth/change-password", {
        method: "POST",
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      toast.success("Password diperbarui.");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setChangingPassword(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14">
      <PageHeader
        eyebrow="Akun saya"
        title={`Halo, ${user.name.split(" ")[0]}`}
        description="Kelola profil dan pantau status reservasi Anda."
        actions={
          <Link
            href="/reservasi"
            className="inline-flex h-11 items-center gap-2 rounded-md bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-dark"
          >
            <CalendarPlus className="h-4 w-4" /> Reservasi baru
          </Link>
        }
      />

      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        {[
          { label: "Akan datang", value: summary.upcoming, icon: CalendarDays },
          { label: "Selesai", value: summary.completed, icon: CheckCircle2 },
          { label: "Total reservasi", value: reservations.length, icon: ReceiptText },
        ].map((item) => (
          <div key={item.label} className="flex items-center gap-3 rounded-md border border-line bg-surface px-4 py-3">
            <item.icon className="h-4 w-4 text-brand" />
            <div>
              <p className="tabular text-lg font-semibold text-fg">{item.value}</p>
              <p className="text-[11px] uppercase tracking-wider text-muted">{item.label}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-8 flex gap-1 border-b border-line" role="tablist" aria-label="Bagian akun">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={[
              "-mb-px border-b-2 px-4 py-2.5 text-sm font-semibold transition-colors",
              tab === t.id ? "border-accent text-brand" : "border-transparent text-muted hover:text-fg",
            ].join(" ")}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "reservations" ? (
        <div className="mt-6">
          {error ? <ErrorState message={error} onRetry={reload} /> : null}
          {reservations.length === 0 ? (
            <div className="rounded-md border border-line bg-surface">
              <EmptyState
                icon={ReceiptText}
                title="Belum ada reservasi"
                description="Reservasi yang Anda buat akan muncul di sini."
                action={
                  <Link href="/reservasi" className="inline-flex h-10 items-center gap-2 rounded-md bg-brand px-4 text-sm font-semibold text-white">
                    Buat reservasi
                  </Link>
                }
              />
            </div>
          ) : (
            <div className="overflow-hidden rounded-md border border-line bg-surface">
              <div className="hidden grid-cols-[1.4fr_1fr_0.9fr_0.8fr_auto] gap-4 border-b border-line bg-bg/60 px-5 py-2.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-muted md:grid">
                <span>Treatment</span>
                <span>Jadwal</span>
                <span>Terapis / tempat perawatan</span>
                <span>Status Reservasi &amp; Pembayaran</span>
                <span className="text-right">Aksi</span>
              </div>
              <ul className="divide-y divide-line">
                {reservations.map((reservation) => (
                  <li key={reservation.id} className="px-4 py-4 md:px-5">
                    <div className="grid gap-3 md:grid-cols-[1.4fr_1fr_0.9fr_0.8fr_auto] md:items-center md:gap-4">
                      <div>
                        <p className="text-sm font-semibold text-fg">{reservation.service.name}</p>
                        <p className="mt-0.5 font-mono text-[11px] text-muted">{reservation.code}</p>
                        <p className="mt-1 flex items-center gap-1.5 text-[12px] text-muted md:hidden">
                          <CalendarDays className="h-3.5 w-3.5" />
                          {formatDateID(reservation.date)} · {minutesToHHMM(reservation.startMinute)}
                        </p>
                      </div>
                      <div className="hidden text-[12px] text-muted md:block">
                        <p className="font-medium text-fg">{formatDateID(reservation.date)}</p>
                        <p className="mt-0.5 flex items-center gap-1"><Clock className="h-3.5 w-3.5" />{minutesToHHMM(reservation.startMinute)}–{minutesToHHMM(reservation.endMinute)}</p>
                      </div>
                      <div className="hidden text-[12px] text-muted md:block">
                        <p>{reservation.therapists.length ? reservation.therapists.map((t) => t.therapist.name).join(", ") : "Belum ditugaskan"}</p>
                        <p className="mt-0.5">{reservation.bed ? reservation.bed.name : "Tempat perawatan belum diatur"}</p>
                      </div>
                      <div className="flex flex-col items-start gap-1">
                        <span className="text-[9px] font-semibold uppercase tracking-wider text-muted">Status Reservasi</span>
                        <CustomerStatusBadge status={reservation.status} />
                        <span className="mt-0.5 text-[9px] font-semibold uppercase tracking-wider text-muted">Status Pembayaran</span>
                        <PaymentBadge status={reservation.paymentStatus} />
                      </div>
                      <div className="flex items-center gap-2 md:justify-end">
                        <Button size="sm" variant="secondary" onClick={() => setSelected(reservation)}>
                          Detail
                        </Button>
                        {canCancel(reservation) ? (
                          <Button size="sm" variant="dangerGhost" onClick={() => setCancelTarget(reservation)}>
                            Batalkan
                          </Button>
                        ) : null}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {loading ? <p className="mt-2 text-xs text-muted">Memuat ulang…</p> : null}
        </div>
      ) : (
        <div className="mt-6 grid gap-8 lg:grid-cols-2">
          <section className="rounded-md border border-line bg-surface p-5">
            <h2 className="flex items-center gap-2 font-serif text-xl text-fg"><UserRound className="h-4 w-4 text-brand" /> Data profil</h2>
            <form onSubmit={saveProfile} className="mt-4 space-y-4">
              <Field label="Nama lengkap" htmlFor="p-name" required>
                <Input id="p-name" value={name} onChange={(e) => setName(e.target.value)} required />
              </Field>
              <Field label="No. telepon / WhatsApp" htmlFor="p-phone" required>
                <Input id="p-phone" value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" required />
              </Field>
              <Field label="Email" htmlFor="p-email">
                <Input id="p-email" value={user.email} disabled />
              </Field>
              <Field label="Kewarganegaraan" htmlFor="p-nationality">
                <Select id="p-nationality" value={nationality} onChange={(e) => setNationality(e.target.value)}>
                  <option value="">Pilih negara</option>
                  {COUNTRY_NAMES.map((country) => (
                    <option key={country} value={country}>{country}</option>
                  ))}
                </Select>
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Tanggal lahir (opsional)" htmlFor="p-dob">
                  <Input id="p-dob" type="date" value={dob ?? ""} onChange={(e) => setDob(e.target.value)} />
                </Field>
                <Field label="Jenis kelamin (opsional)" htmlFor="p-gender">
                  <Select id="p-gender" value={gender ?? ""} onChange={(e) => setGender(e.target.value)}>
                    <option value="">Tidak diisi</option>
                    <option value="PEREMPUAN">Perempuan</option>
                    <option value="LAKI_LAKI">Laki-laki</option>
                    <option value="LAINNYA">Lainnya</option>
                  </Select>
                </Field>
              </div>
              <Button type="submit" loading={savingProfile}>Simpan profil</Button>
            </form>
          </section>

          <section className="rounded-md border border-line bg-surface p-5">
            <h2 className="flex items-center gap-2 font-serif text-xl text-fg"><KeyRound className="h-4 w-4 text-brand" /> Ganti password</h2>
            <form onSubmit={changePassword} className="mt-4 space-y-4">
              <Field label="Password saat ini" htmlFor="cur-pass" required>
                <Input id="cur-pass" type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} autoComplete="current-password" required />
              </Field>
              <Field label="Password baru" htmlFor="new-pass" required hint="Minimal 8 karakter.">
                <Input id="new-pass" type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} autoComplete="new-password" required />
              </Field>
              <Field label="Ulangi password baru" htmlFor="conf-pass" required>
                <Input id="conf-pass" type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} autoComplete="new-password" required />
              </Field>
              <Button type="submit" variant="outline" loading={changingPassword}>Perbarui password</Button>
            </form>
            <div className="mt-6 border-t border-line pt-4 text-[12px] leading-relaxed text-muted">
              <p className="flex items-start gap-2"><MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand" />Perubahan atau pembatalan reservasi: hubungi admin.</p>
            </div>
          </section>
        </div>
      )}

      <Modal
        open={!!selected}
        onOpenChange={(open) => !open && setSelected(null)}
        title={selected ? selected.service.name : "Detail reservasi"}
        description={selected ? selected.code : undefined}
        size="lg"
        footer={
          selected && canCancel(selected) ? (
            <Button
              variant="danger"
              onClick={() => {
                setCancelTarget(selected);
                setSelected(null);
              }}
            >
              <XCircle className="h-4 w-4" /> Batalkan reservasi
            </Button>
          ) : null
        }
      >
        {selected ? (
          <div className="space-y-5 text-sm">
            <div className="flex flex-wrap items-start gap-3">
              <div className="flex flex-col items-start gap-1">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-muted">Status Reservasi</span>
                <CustomerStatusBadge status={selected.status} />
              </div>
              <div className="flex flex-col items-start gap-1">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-muted">Status Pembayaran</span>
                <PaymentBadge status={selected.paymentStatus} />
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <p className="text-[11px] uppercase tracking-wider text-muted">Jadwal</p>
                <p className="mt-0.5 font-medium text-fg">{formatDateID(selected.date)}</p>
                <p className="text-[12px] text-muted">{minutesToHHMM(selected.startMinute)}–{minutesToHHMM(selected.endMinute)} WITA</p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-wider text-muted">Tamu</p>
                <p className="mt-0.5 flex items-center gap-1.5 font-medium text-fg"><Users className="h-4 w-4 text-brand" />{selected.guests} orang</p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-wider text-muted">Terapis</p>
                <p className="mt-0.5 text-fg">{selected.therapists.length ? selected.therapists.map((t) => t.therapist.name).join(", ") : "Belum ditugaskan"}</p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-wider text-muted">Tempat perawatan</p>
                <p className="mt-0.5 text-fg">{selected.bed ? `${selected.bed.name}${selected.bed.area ? ` · ${selected.bed.area}` : ""}` : "Belum diatur"}</p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-wider text-muted">Total</p>
                <p className="mt-0.5 font-medium tabular text-fg">{rupiah(selected.totalAmount)}</p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-wider text-muted">Dibuat</p>
                <p className="mt-0.5 text-fg">{formatDateTimeID(selected.createdAt)} WITA</p>
              </div>
            </div>
            {selected.notes ? (
              <div>
                <p className="text-[11px] uppercase tracking-wider text-muted">Catatan</p>
                <p className="mt-1 rounded-md border border-line bg-bg/60 px-3 py-2 text-[13px] text-fg">{selected.notes}</p>
              </div>
            ) : null}
            {selected.cancelReason ? (
              <p className="rounded-md border border-danger/20 bg-danger-soft px-3 py-2 text-[12px] text-danger">Alasan batal: {selected.cancelReason}</p>
            ) : null}
            <p className="rounded-md border border-line bg-bg px-3 py-2 text-[12px] leading-relaxed text-muted">
              Pembatalan mandiri hanya tersedia sebelum jadwal dimulai dan selama reservasi belum dibayar.
            </p>
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={!!cancelTarget}
        onOpenChange={(open) => {
          if (!open) {
            setCancelTarget(null);
            setCancelReason("");
          }
        }}
        title="Batalkan reservasi?"
        description={
          <div className="space-y-3">
            <p>
              Reservasi <strong>{cancelTarget?.code}</strong> pada {cancelTarget ? formatDateID(cancelTarget.date) : ""}{" "}
              {cancelTarget ? minutesToHHMM(cancelTarget.startMinute) : ""} akan dibatalkan. Tindakan ini tidak dapat diurungkan.
            </p>
            <label className="block text-[12px] font-semibold text-fg">
              Alasan (opsional)
              <input
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                className="mt-1 w-full rounded-md border border-line px-3 py-2 text-sm font-normal"
                placeholder="Mis. perubahan rencana"
                maxLength={240}
              />
            </label>
            <p className="rounded border border-line bg-bg px-2.5 py-2 text-[11px] text-muted">
              Pembatalan mandiri hanya tersedia sebelum jadwal dimulai.
            </p>
          </div>
        }
        confirmLabel="Ya, batalkan"
        loading={cancelling}
        onConfirm={doCancel}
      />
    </div>
  );
}
