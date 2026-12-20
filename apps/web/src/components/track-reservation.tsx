"use client";

import { useEffect, useState } from "react";
import { CalendarDays, CheckCircle2, Clock, Mail, MapPin, Phone, Search, UserRound, Users, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { CustomerStatusBadge, PaymentBadge } from "@/components/ui/status-badge";
import { EmptyState } from "@/components/ui/feedback";
import { apiFetch, errorMessage } from "@/lib/api-client";
import type { Reservation } from "@/lib/types";
import { formatDateID, minutesToHHMM, rupiah } from "@/lib/utils";

function ConfirmationNotice({
  reservation,
  contact,
}: {
  reservation: Reservation;
  contact?: { phone: string; email: string };
}) {
  const contactLine = contact ? (
    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px]">
      <a href={`tel:${contact.phone.replace(/[^\d+]/g, "")}`} className="inline-flex items-center gap-1 font-semibold text-brand hover:underline">
        <Phone className="h-3 w-3" /> {contact.phone}
      </a>
      <a href={`mailto:${contact.email}`} className="inline-flex items-center gap-1 font-semibold text-brand hover:underline">
        <Mail className="h-3 w-3" /> {contact.email}
      </a>
    </div>
  ) : null;

  const confirmed = ["CONFIRMED", "RESCHEDULED", "COMPLETED"].includes(reservation.status);

  if (confirmed) {
    return (
      <div className="border-b border-success/25 bg-success-soft/60 px-5 py-4 sm:px-6">
        <p className="flex items-center gap-2 text-[13px] font-semibold text-success">
          <CheckCircle2 className="h-4 w-4" /> Dikonfirmasi
        </p>
        <p className="mt-1 text-[12px] leading-relaxed text-success/90">
          Reservasi Anda sudah dikonfirmasi admin untuk {formatDateID(reservation.date)},{" "}
          {minutesToHHMM(reservation.startMinute)}–{minutesToHHMM(reservation.endMinute)} WITA.
          Terapis: {reservation.therapists.map((t) => t.therapist.name).join(", ") || "belum diatur"}.
          Tempat perawatan: {reservation.bed?.name ?? "belum diatur"}.
        </p>
        <p className="mt-1 text-[11px] text-success/80">Datang sekitar 10 menit sebelum jadwal.</p>
        {contactLine}
      </div>
    );
  }

  const rejected = reservation.status === "REJECTED";
  const cancelled = reservation.status === "CANCELLED";
  if (rejected || cancelled) {
    const reason = rejected ? reservation.rejectionReason : reservation.cancelReason;
    return (
      <div className="border-b border-danger/25 bg-danger-soft/50 px-5 py-4 sm:px-6">
        <p className="flex items-center gap-2 text-[13px] font-semibold text-danger">
          <XCircle className="h-4 w-4" /> {rejected ? "Ditolak" : "Dibatalkan"}
        </p>
        <p className="mt-1 text-[12px] leading-relaxed text-danger/90">
          Reservasi ini {rejected ? "ditolak" : "dibatalkan"}. Alasan: {reason || "tidak disebutkan"}.
        </p>
        {contactLine}
      </div>
    );
  }

  return (
    <div className="border-b border-warning/30 bg-warning-soft/60 px-5 py-4 sm:px-6">
      <p className="flex items-center gap-2 text-[13px] font-semibold text-[#6f5310]">
        <Clock className="h-4 w-4" /> Menunggu Konfirmasi
      </p>
      <p className="mt-1 text-[12px] leading-relaxed text-[#6f5310]/90">
        Reservasi Anda belum dikonfirmasi admin. Admin akan memeriksa ketersediaan terapis dan tempat perawatan, lalu memperbarui status.
      </p>
      {contactLine}
    </div>
  );
}

export function TrackReservation({ contact }: { contact?: { phone: string; email: string } }) {
  const [code, setCode] = useState("");
  const [phone, setPhone] = useState("");
  const [reservation, setReservation] = useState<Reservation | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searched, setSearched] = useState(false);

  async function runSearch(codeValue: string, phoneValue: string) {
    if (!codeValue.trim() || phoneValue.trim().length < 8) {
      setError("Isi kode reservasi dan nomor telepon dengan lengkap.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<{ reservation: Reservation }>(
        `/api/reservations/track?code=${encodeURIComponent(codeValue.trim())}&phone=${encodeURIComponent(phoneValue.trim())}`,
      );
      setReservation(data.reservation);
      setSearched(true);
    } catch (err) {
      setReservation(null);
      setError(errorMessage(err));
      setSearched(true);
    } finally {
      setLoading(false);
    }
  }

  async function search() {
    await runSearch(code, phone);
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const initialCode = params.get("code") ?? "";
    const initialPhone = params.get("phone") ?? "";
    setCode(initialCode);
    setPhone(initialPhone);
    if (initialCode && initialPhone) void runSearch(initialCode, initialPhone);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="space-y-8">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void search();
        }}
        className="rounded-lg border border-line bg-surface p-5 sm:p-6"
      >
        <div className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <Field label="Kode reservasi" htmlFor="code" required>
            <Input
              id="code"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="BPS-XXXX-XXXX"
              className="font-mono uppercase tracking-wide"
              autoComplete="off"
            />
          </Field>
          <Field label="Nomor telepon" htmlFor="phone" required>
            <Input
              id="phone"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="08xx / +62…"
              inputMode="tel"
              autoComplete="tel"
            />
          </Field>
          <Button type="submit" className="h-11" loading={loading}>
            <Search className="h-4 w-4" />
            {loading ? "Mencari…" : "Lacak"}
          </Button>
        </div>
      </form>

      {error && !reservation ? (
        <div role="alert" className="rounded-md border border-danger/25 bg-danger-soft/60 px-4 py-3 text-sm text-danger">
          <p className="font-semibold">Reservasi tidak dapat ditampilkan</p>
          <p className="mt-0.5 text-[13px]">{error}</p>
        </div>
      ) : null}

      {searched && !reservation && !error ? (
        <EmptyState icon={Search} title="Reservasi tidak ditemukan" description="Periksa kembali kode dan nomor telepon." />
      ) : null}

      {reservation ? (
        <div className="overflow-hidden rounded-lg border border-line bg-surface">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-bg/60 px-5 py-4 sm:px-6">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">Kode reservasi</p>
              <p className="mt-0.5 font-mono text-lg font-semibold tracking-wide text-fg">{reservation.code}</p>
            </div>
            <div className="flex flex-wrap items-start gap-3">
              <div className="flex flex-col items-start gap-1">
                <span className="text-[9px] font-semibold uppercase tracking-wider text-muted">Status Reservasi</span>
                <CustomerStatusBadge status={reservation.status} />
              </div>
              <div className="flex flex-col items-start gap-1">
                <span className="text-[9px] font-semibold uppercase tracking-wider text-muted">Status Pembayaran</span>
                <PaymentBadge status={reservation.paymentStatus} />
              </div>
            </div>
          </div>

          <ConfirmationNotice reservation={reservation} contact={contact} />

          <div className="grid gap-5 px-5 py-5 sm:grid-cols-2 sm:px-6">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-muted">Treatment</p>
              <p className="mt-0.5 text-sm font-semibold text-fg">{reservation.service.name}</p>
              <p className="mt-1 flex items-center gap-1.5 text-[12px] text-muted">
                <Clock className="h-3.5 w-3.5" /> {reservation.service.durationMinutes} menit
              </p>
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-wider text-muted">Jadwal</p>
              <p className="mt-0.5 flex items-center gap-1.5 text-sm font-semibold text-fg">
                <CalendarDays className="h-4 w-4 text-brand" /> {formatDateID(reservation.date)}
              </p>
              <p className="mt-1 text-[12px] text-muted">
                {minutesToHHMM(reservation.startMinute)}–{minutesToHHMM(reservation.endMinute)} WITA
              </p>
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-wider text-muted">Pemesan</p>
              <p className="mt-0.5 flex items-center gap-1.5 text-sm text-fg">
                <UserRound className="h-4 w-4 text-brand" /> {reservation.guestName}
              </p>
              <p className="mt-1 text-[12px] text-muted">{reservation.guestPhone}</p>
              <p className="mt-1 flex items-center gap-1.5 text-[12px] text-muted">
                <Users className="h-3.5 w-3.5" /> {reservation.guests} tamu
              </p>
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-wider text-muted">Total estimasi</p>
              <p className="mt-0.5 font-semibold tabular text-fg">{rupiah(reservation.totalAmount)}</p>
              <p className="mt-1 text-[12px] text-muted">Pembayaran dilakukan di lokasi.</p>
            </div>
          </div>

          <div className="border-t border-line bg-bg/40 px-5 py-4 sm:px-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <p className="text-[11px] uppercase tracking-wider text-muted">Terapis</p>
                {reservation.therapists.length > 0 ? (
                  <p className="mt-1 text-sm text-fg">{reservation.therapists.map((t) => t.therapist.name).join(", ")}</p>
                ) : (
                  <p className="mt-1 text-sm text-muted">Belum diatur — menunggu konfirmasi admin.</p>
                )}
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-wider text-muted">Tempat perawatan</p>
                <p className="mt-1 text-sm text-fg">
                  {reservation.bed ? `${reservation.bed.name}${reservation.bed.area ? ` · ${reservation.bed.area}` : ""}` : "Belum diatur"}
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-start gap-2 border-t border-line px-5 py-3 text-[11px] leading-relaxed text-muted sm:px-6">
            <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand" />
            Perubahan atau pembatalan: hubungi admin.
          </div>
        </div>
      ) : null}
    </div>
  );
}
