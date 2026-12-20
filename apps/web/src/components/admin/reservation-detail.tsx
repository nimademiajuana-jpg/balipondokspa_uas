"use client";

import { useEffect, useState } from "react";
import {
  CalendarClock,
  Check,
  CheckCircle2,
  CircleDollarSign,
  Clock,
  CreditCard,
  Loader2,
  MessageCircle,
  PackageSearch,
  Trash2,
  UserRound,
  Users,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/dialog";
import { PaymentBadge, StatusBadge } from "@/components/ui/status-badge";
import { apiFetch, errorMessage } from "@/lib/api-client";
import { reservationStatus } from "@/lib/status";
import type { Availability, Reservation, Service } from "@/lib/types";
import {
  formatDateID,
  formatDateTimeID,
  hhmmToMinutes,
  minutesToHHMM,
  rupiah,
  todayISO,
} from "@/lib/utils";

type Action =
  | "reject"
  | "reschedule"
  | "payment"
  | "delete"
  | "cancel"
  | "service"
  | null;

function whatsappNumber(phone: string) {
  let digits = phone.replace(/\D/g, "");
  if (digits.startsWith("0")) digits = `62${digits.slice(1)}`;
  else if (!digits.startsWith("62")) digits = `62${digits}`;
  return digits;
}

function paymentMethodLabel(method?: string | null) {
  if (method === "CASH") return "Tunai";
  if (method === "DEBIT") return "Kartu debit";
  if (method === "CREDIT") return "Kartu kredit";
  return "-";
}

function buildWhatsappMessage(reservation: Reservation) {
  const therapists = reservation.therapists.map((row) => row.therapist.name).join(", ") || "Belum ditugaskan";
  const bed = reservation.bed
    ? `${reservation.bed.name}${reservation.bed.area ? ` (${reservation.bed.area})` : ""}`
    : "Belum diatur";
  const paid = reservation.paymentStatus === "PAID";
  const paymentLine = paid
    ? `Pembayaran: Sudah Dibayar${reservation.payment ? ` — ${rupiah(reservation.payment.amount)} (${paymentMethodLabel(reservation.payment.method)})` : ""}`
    : `Pembayaran: Belum Dibayar — total ${rupiah(reservation.totalAmount)} (dibayar di lokasi)`;
  return [
    `Halo ${reservation.guestName}, berikut konfirmasi reservasi Anda di Bali Pondok Spa.`,
    ``,
    `Kode reservasi: ${reservation.code}`,
    `Treatment: ${reservation.service.name}`,
    `Tanggal: ${formatDateID(reservation.date)}`,
    `Jam: ${minutesToHHMM(reservation.startMinute)}–${minutesToHHMM(reservation.endMinute)} WITA`,
    `Jumlah tamu: ${reservation.guests} orang`,
    `Tempat perawatan: ${bed}`,
    `Terapis: ${therapists}`,
    paymentLine,
    ``,
    `Mohon balas pesan ini bila ada pertanyaan. Sampai jumpa di Bali Pondok Spa.`,
  ].join("\n");
}

export function ReservationDetailModal({
  reservation,
  open,
  onClose,
  onChanged,
}: {
  reservation: Reservation | null;
  open: boolean;
  onClose: () => void;
  onChanged: (updated: Reservation) => void;
}) {
  const [action, setAction] = useState<Action>(null);
  const [busy, setBusy] = useState(false);

  const [availability, setAvailability] = useState<Availability | null>(null);
  const [loadingAvailability, setLoadingAvailability] = useState(false);
  const [bedId, setBedId] = useState<string>("");

  const [rejectReason, setRejectReason] = useState("");
  const [cancelReason, setCancelReason] = useState("");
  const [newDate, setNewDate] = useState("");
  const [newTime, setNewTime] = useState("");

  const [method, setMethod] = useState<"CASH" | "DEBIT" | "CREDIT">("CASH");
  const [paidAt, setPaidAt] = useState("");
  const [confirmPaymentRemoval, setConfirmPaymentRemoval] = useState(false);
  const [whatsappMessage, setWhatsappMessage] = useState("");
  const [whatsappOpened, setWhatsappOpened] = useState(false);

  const [services, setServices] = useState<Service[]>([]);
  const [serviceId, setServiceId] = useState("");
  const [selectedTherapistIds, setSelectedTherapistIds] = useState<string[]>([]);
  const [savingAssignment, setSavingAssignment] = useState(false);

  useEffect(() => {
    if (!reservation) return;
    setAction(null);
    setConfirmPaymentRemoval(false);
    setWhatsappOpened(false);
    setWhatsappMessage("");
    setRejectReason("");
    setCancelReason("");
    setNewDate(reservation.date);
    setNewTime(minutesToHHMM(reservation.startMinute));
    setBedId(reservation.bed?.id ?? "");
    setMethod((reservation.payment?.method as "CASH" | "DEBIT" | "CREDIT") ?? "CASH");
    setPaidAt(localDateTimeValue());
    setServiceId(reservation.serviceId);
    setSelectedTherapistIds(reservation.therapists.map((row) => row.therapist.id));
  }, [reservation?.id, reservation?.date, reservation?.startMinute]);

  useEffect(() => {
    if (!open || services.length > 0) return;
    apiFetch<{ services: Service[] }>("/api/admin/services")
      .then((data) => setServices(data.services.filter((service) => service.isActive)))
      .catch(() => setServices([]));
  }, [open, services.length]);

  const canEdit = reservation
    ? !["REJECTED", "CANCELLED", "COMPLETED"].includes(reservation.status)
    : false;

  const bedOptions = availability?.beds ?? [];

  async function loadAvailability() {
    if (!reservation) return;
    setLoadingAvailability(true);
    try {
      const data = await apiFetch<Availability>(
        `/api/admin/availability?date=${reservation.date}&startMinute=${reservation.startMinute}&endMinute=${reservation.endMinute}&excludeReservationId=${reservation.id}`,
      );
      setAvailability(data);
      setBedId((current) => {
        const stillAvailable = data.beds.find((option) => option.id === current && option.available);
        if (stillAvailable) return current;
        return data.beds.find((option) => option.available)?.id ?? "";
      });
      setSelectedTherapistIds((current) =>
        current.filter((id) => data.therapists.some((option) => option.id === id && option.available)),
      );
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setLoadingAvailability(false);
    }
  }

  useEffect(() => {
    if (open && canEdit) void loadAvailability();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, reservation?.id, reservation?.date, reservation?.startMinute]);

  async function run(fn: () => Promise<Reservation>, success: string) {
    setBusy(true);
    try {
      const updated = await fn();
      toast.success(success);
      onChanged(updated);
      setAction(null);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function saveAssignment(showToast = true): Promise<Reservation | null> {
    if (!reservation) return null;
    if (!bedId) {
      toast.error("Pilih tempat perawatan terlebih dahulu.");
      return null;
    }
    if (selectedTherapistIds.length !== reservation.requiredTherapists) {
      toast.error(`Pilih tepat ${reservation.requiredTherapists} terapis.`);
      return null;
    }
    setSavingAssignment(true);
    try {
      const response = await apiFetch<{ reservation: Reservation }>(
        `/api/admin/reservations/${reservation.id}/therapists`,
        {
          method: "POST",
          body: JSON.stringify({ therapistIds: selectedTherapistIds, bedId }),
        },
      );
      onChanged(response.reservation);
      if (showToast) toast.success("Tempat perawatan dan terapis disimpan.");
      return response.reservation;
    } catch (error) {
      toast.error(errorMessage(error));
      return null;
    } finally {
      setSavingAssignment(false);
    }
  }

  function openWhatsapp(updated: Reservation, message: string) {
    const phone = whatsappNumber(updated.guestPhone);
    const url = `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
    window.open(url, "_blank", "noopener,noreferrer");
    setWhatsappMessage(message);
    setWhatsappOpened(true);
  }

  async function prepareWhatsapp() {
    if (!reservation) return;
    if (!reservation.guestPhone || whatsappNumber(reservation.guestPhone).length < 8) {
      toast.error("Nomor WhatsApp pelanggan tidak tersedia pada reservasi ini.");
      return;
    }
    const updated = await saveAssignment(false);
    if (!updated) return;
    openWhatsapp(updated, buildWhatsappMessage(updated));
    toast.info("Pesan WhatsApp dibuka. Status belum berubah sampai Anda menandai konfirmasi.");
  }

  async function recordWhatsappConfirmation() {
    if (!reservation) return;
    if (!bedId) {
      toast.error("Pilih tempat perawatan terlebih dahulu.");
      return;
    }
    setBusy(true);
    try {
      const response = await apiFetch<{ reservation: Reservation }>(
        `/api/admin/reservations/${reservation.id}/confirm`,
        {
          method: "POST",
          body: JSON.stringify({
            bedId,
            therapistIds: selectedTherapistIds,
            channel: "WHATSAPP",
          }),
        },
      );
      onChanged(response.reservation);
      setWhatsappOpened(false);
      setWhatsappMessage("");
      toast.success("Reservasi dikonfirmasi via WhatsApp.");
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  function rejectReservation() {
    if (!reservation) return;
    if (rejectReason.trim().length < 3) {
      toast.error("Tuliskan alasan penolakan.");
      return;
    }
    void run(
      () =>
        apiFetch<{ reservation: Reservation }>(`/api/admin/reservations/${reservation.id}/reject`, {
          method: "POST",
          body: JSON.stringify({ reason: rejectReason.trim() }),
        }).then((r) => r.reservation),
      "Reservasi ditolak. Status pelanggan diperbarui.",
    );
  }

  function reschedule() {
    if (!reservation) return;
    const minutes = hhmmToMinutes(newTime);
    if (!newDate || Number.isNaN(minutes)) {
      toast.error("Isi tanggal dan jam baru.");
      return;
    }
    void run(
      () =>
        apiFetch<{ reservation: Reservation }>(`/api/admin/reservations/${reservation.id}/reschedule`, {
          method: "POST",
          body: JSON.stringify({ date: newDate, startMinute: minutes }),
        }).then((r) => r.reservation),
      "Jadwal diperbarui. Pelanggan menerima notifikasi.",
    );
  }

  function saveService() {
    if (!reservation) return;
    if (!serviceId) {
      toast.error("Pilih treatment terlebih dahulu.");
      return;
    }
    if (serviceId === reservation.serviceId) {
      toast.info("Treatment tidak berubah.");
      setAction(null);
      return;
    }
    void run(
      () =>
        apiFetch<{ reservation: Reservation }>(`/api/admin/reservations/${reservation.id}/service`, {
          method: "POST",
          body: JSON.stringify({ serviceId }),
        }).then((r) => r.reservation),
      "Treatment dan total tagihan diperbarui.",
    );
  }

  function recordPayment() {
    if (!reservation) return;
    const iso = paidAt ? new Date(`${paidAt}:00+08:00`).toISOString() : undefined;
    void run(
      () =>
        apiFetch<{ reservation: Reservation }>(`/api/admin/reservations/${reservation.id}/payment`, {
          method: "POST",
          body: JSON.stringify({ amount: reservation.totalAmount, method, paidAt: iso }),
        }).then((r) => r.reservation),
      "Pembayaran dicatat sebagai Sudah Dibayar.",
    );
  }

  function removePayment() {
    if (!reservation) return;
    setBusy(true);
    apiFetch<{ reservation: Reservation }>(`/api/admin/reservations/${reservation.id}/payment`, { method: "DELETE" })
      .then((r) => {
        toast.success("Status pembayaran diubah menjadi Belum Dibayar.");
        setConfirmPaymentRemoval(false);
        onChanged(r.reservation);
      })
      .catch((error) => toast.error(errorMessage(error)))
      .finally(() => setBusy(false));
  }

  function deleteReservation() {
    if (!reservation) return;
    setBusy(true);
    apiFetch(`/api/admin/reservations/${reservation.id}`, { method: "DELETE" })
      .then(() => {
        toast.success("Reservasi dihapus.");
        onClose();
      })
      .catch((error) => toast.error(errorMessage(error)))
      .finally(() => setBusy(false));
  }

  function completeReservation() {
    if (!reservation) return;
    void run(
      () =>
        apiFetch<{ reservation: Reservation }>(`/api/admin/reservations/${reservation.id}/complete`, {
          method: "POST",
        }).then((r) => r.reservation),
      "Reservasi ditandai selesai. Pelanggan menerima notifikasi.",
    );
  }

  function cancelReservation() {
    if (!reservation) return;
    if (cancelReason.trim().length < 3) {
      toast.error("Tuliskan alasan pembatalan.");
      return;
    }
    void run(
      () =>
        apiFetch<{ reservation: Reservation }>(`/api/admin/reservations/${reservation.id}/cancel`, {
          method: "POST",
          body: JSON.stringify({ reason: cancelReason.trim() }),
        }).then((r) => r.reservation),
      "Reservasi dibatalkan. Pelanggan menerima notifikasi.",
    );
  }

  return (
    <Modal
      open={open}
      onOpenChange={(value) => {
        if (!value) {
          setAction(null);
          onClose();
        }
      }}
      title={reservation ? reservation.service.name : "Detail reservasi"}
      description={reservation ? `${reservation.code} · dibuat ${formatDateTimeID(reservation.createdAt)} WITA` : undefined}
      size="lg"
      footer={
        reservation ? (
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              {canEdit ? (
                <Button size="sm" variant="outline" onClick={() => setAction(action === "reschedule" ? null : "reschedule")}>
                  <CalendarClock className="h-3.5 w-3.5" /> Ubah jadwal
                </Button>
              ) : null}
              {canEdit && !reservation.payment ? (
                <Button size="sm" variant="outline" onClick={() => setAction(action === "service" ? null : "service")}>
                  <PackageSearch className="h-3.5 w-3.5" /> Edit paket
                </Button>
              ) : null}
              {reservation.paymentStatus === "UNPAID" &&
              !["PENDING", "REJECTED", "CANCELLED"].includes(reservation.status) ? (
                <Button size="sm" variant="outline" onClick={() => setAction(action === "payment" ? null : "payment")}>
                  <CreditCard className="h-3.5 w-3.5" /> Catat bayar
                </Button>
              ) : null}
              {canEdit && reservation.status === "PENDING" ? (
                <Button size="sm" variant="dangerGhost" onClick={() => setAction(action === "reject" ? null : "reject")}>
                  <XCircle className="h-3.5 w-3.5" /> Tolak
                </Button>
              ) : null}
              {canEdit && ["CONFIRMED", "RESCHEDULED"].includes(reservation.status) ? (
                <Button size="sm" variant="dangerGhost" onClick={() => setAction(action === "cancel" ? null : "cancel")}>
                  <XCircle className="h-3.5 w-3.5" /> Batalkan
                </Button>
              ) : null}
              {!reservation.payment && ["REJECTED", "CANCELLED"].includes(reservation.status) ? (
                <Button size="sm" variant="dangerGhost" onClick={() => setAction("delete")}>
                  <Trash2 className="h-3.5 w-3.5" /> Hapus
                </Button>
              ) : null}
            </div>
            <Button size="sm" variant="secondary" onClick={onClose}>Tutup</Button>
          </div>
        ) : null
      }
    >
      {reservation ? (
        <div className="space-y-5">
          <div className="flex flex-wrap items-start gap-3">
            <div className="flex flex-col items-start gap-1">
              <span className="text-[9px] font-semibold uppercase tracking-wider text-muted">Status Reservasi</span>
              <StatusBadge status={reservation.status} />
            </div>
            <div className="flex flex-col items-start gap-1">
              <span className="text-[9px] font-semibold uppercase tracking-wider text-muted">Status Pembayaran</span>
              <PaymentBadge status={reservation.paymentStatus} />
            </div>
          </div>

          <ReservationFlow reservation={reservation} />

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">Pelanggan</p>
              <p className="mt-0.5 flex items-center gap-1.5 text-sm font-medium text-fg">
                <UserRound className="h-3.5 w-3.5 text-brand" /> {reservation.guestName}
              </p>
              <p className="mt-0.5 text-[12px] text-muted">{reservation.guestPhone}</p>
              {reservation.guestEmail ? <p className="text-[12px] text-muted">{reservation.guestEmail}</p> : null}
              {reservation.nationality ? <p className="text-[12px] text-muted">Kewarganegaraan: {reservation.nationality}</p> : null}
              <p className="mt-1 flex items-center gap-1.5 text-[12px] text-muted">
                <Users className="h-3.5 w-3.5" /> {reservation.guests} tamu
              </p>
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">Jadwal</p>
              <p className="mt-0.5 text-sm font-medium text-fg">{formatDateID(reservation.date)}</p>
              <p className="mt-0.5 flex items-center gap-1.5 text-[12px] text-muted">
                <Clock className="h-3.5 w-3.5" /> {minutesToHHMM(reservation.startMinute)}–{minutesToHHMM(reservation.endMinute)} WITA
              </p>
              <p className="mt-1 text-[12px] text-muted">{reservation.service.durationMinutes} menit · butuh {reservation.requiredTherapists} terapis</p>
              <p className="mt-0.5 tabular text-[13px] font-semibold text-fg">{rupiah(reservation.totalAmount)}</p>
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">Informasi pembayaran</p>
              <div className="mt-1 inline-flex overflow-hidden rounded-md border border-line">
                {(["PAID", "UNPAID"] as const).map((value) => {
                  const active = reservation.paymentStatus === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      onClick={() => {
                        if (value === "PAID") {
                          if (!reservation.payment) setAction("payment");
                        } else if (reservation.payment) {
                          setConfirmPaymentRemoval(true);
                        }
                      }}
                      aria-pressed={active}
                      disabled={busy || (value === "UNPAID" && reservation.status === "COMPLETED")}
                      title={
                        value === "UNPAID" && reservation.status === "COMPLETED"
                          ? "Pembayaran reservasi selesai tidak dapat dibatalkan"
                          : undefined
                      }
                      className={`h-8 px-3 text-[11px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                        active
                          ? value === "PAID"
                            ? "bg-success text-white"
                            : "bg-warning-soft text-[#6f5310]"
                          : "bg-surface text-muted hover:bg-bg"
                      }`}
                    >
                      {value === "PAID" ? "Sudah Dibayar" : "Belum Dibayar"}
                    </button>
                  );
                })}
              </div>
              {reservation.payment ? (
                <>
                  <p className="mt-1 text-[12px] text-fg">
                    {rupiah(reservation.payment.amount)} · {paymentMethodLabel(reservation.payment.method)}
                  </p>
                  <p className="text-[11px] text-muted">{formatDateTimeID(reservation.payment.paidAt)} WITA</p>
                </>
              ) : (
                <p className="mt-1 text-[12px] text-muted">Belum ada pembayaran dicatat.</p>
              )}
              {confirmPaymentRemoval ? (
                <div className="mt-2 rounded-md border border-danger/25 bg-danger-soft/30 px-3 py-2">
                  <p className="text-[11px] text-fg">
                    Batalkan catatan pembayaran? Status menjadi Belum Dibayar dan laporan penerimaan berubah.
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Button size="sm" variant="danger" loading={busy} onClick={removePayment}>
                      Ya, batalkan pembayaran
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setConfirmPaymentRemoval(false)}>
                      Batal
                    </Button>
                  </div>
                </div>
              ) : null}
            </div>
          </div>

          {reservation.notes ? (
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">Catatan pelanggan</p>
              <p className="mt-1 rounded-md border border-line bg-bg/60 px-3 py-2 text-[13px] text-fg">{reservation.notes}</p>
            </div>
          ) : null}

          {reservation.rejectionReason ? (
            <p className="rounded-md border border-danger/20 bg-danger-soft px-3 py-2 text-[12px] text-danger">
              Alasan penolakan: {reservation.rejectionReason}
            </p>
          ) : null}
          {reservation.cancelReason ? (
            <p className="rounded-md border border-danger/20 bg-danger-soft px-3 py-2 text-[12px] text-danger">
              Alasan batal: {reservation.cancelReason}
            </p>
          ) : null}

          {canEdit ? (
            <div className="rounded-md border border-line bg-bg/40 p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-[13px] font-semibold text-fg">Tempat perawatan &amp; terapis</p>
                  <p className="mt-0.5 text-[11px] text-muted">
                    Pilih tempat perawatan dan terapis. Pilihan disimpan ke reservasi dan dipakai untuk memantau status
                    Tersedia/Tidak tersedia.
                  </p>
                </div>
                <span className="rounded-full border border-line bg-surface px-2 py-0.5 text-[10px] font-semibold text-muted">
                  {selectedTherapistIds.length}/{reservation.requiredTherapists} terapis dipilih
                </span>
              </div>

              {loadingAvailability ? (
                <p className="mt-3 flex items-center gap-2 text-[12px] text-muted">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> Memeriksa ketersediaan…
                </p>
              ) : (
                <>
                  <div className="mt-3">
                    <p className="text-[11px] font-semibold text-fg">Tempat perawatan</p>
                    <div className="mt-2 grid gap-1.5 sm:grid-cols-3">
                      {bedOptions.map((option) => (
                        <label
                          key={option.id}
                          className={[
                            "flex cursor-pointer items-start gap-2 rounded border px-2.5 py-2 text-[12px]",
                            option.available
                              ? "border-line bg-surface hover:border-line-strong"
                              : "cursor-not-allowed border-line bg-bg/60 text-muted/60",
                          ].join(" ")}
                        >
                          <input
                            type="radio"
                            name="bed"
                            className="mt-0.5 h-3.5 w-3.5 accent-[#6B4226]"
                            checked={bedId === option.id}
                            disabled={!option.available}
                            onChange={() => setBedId(option.id)}
                          />
                          <span>
                            <span className="block font-medium text-fg">{option.name}</span>
                            <span className="block text-[10px] text-muted">{option.area}</span>
                            <span className={`block text-[10px] font-semibold ${option.available ? "text-success" : "text-danger"}`}>
                              {option.available ? "Tersedia" : "Tidak tersedia"}
                            </span>
                          </span>
                        </label>
                      ))}
                    </div>
                    {bedOptions.length === 0 || bedOptions.every((option) => !option.available) ? (
                      <p className="mt-2 rounded border border-danger/20 bg-danger-soft px-3 py-2 text-[11px] text-danger">
                        Semua tempat perawatan terpakai pada slot ini. Pilih waktu lain melalui “Ubah jadwal”.
                      </p>
                    ) : null}
                  </div>

                  <div className="mt-3">
                    <p className="text-[11px] font-semibold text-fg">Terapis</p>
                    <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
                      {(availability?.therapists ?? []).map((option) => {
                        const checked = selectedTherapistIds.includes(option.id);
                        return (
                          <label
                            key={option.id}
                            className={[
                              "flex cursor-pointer items-start gap-2 rounded border px-2.5 py-2 text-[12px]",
                              option.available
                                ? "border-line bg-surface hover:border-line-strong"
                                : "cursor-not-allowed border-line bg-bg/60 text-muted/60",
                            ].join(" ")}
                          >
                            <input
                              type="checkbox"
                              className="mt-0.5 h-3.5 w-3.5 accent-[#6B4226]"
                              checked={checked}
                              disabled={!option.available}
                              onChange={() =>
                                setSelectedTherapistIds((current) =>
                                  current.includes(option.id)
                                    ? current.filter((id) => id !== option.id)
                                    : [...current, option.id],
                                )
                              }
                            />
                            <span>
                              <span className="block font-medium text-fg">{option.name}</span>
                              <span className={`block text-[10px] ${option.available ? "text-success" : "text-danger"}`}>
                                {option.available ? "Tersedia" : option.reason ?? "Tidak tersedia"}
                              </span>
                            </span>
                          </label>
                        );
                      })}
                      {availability && availability.therapists.length === 0 ? (
                        <p className="text-[11px] text-muted">Belum ada terapis aktif.</p>
                      ) : null}
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <Button
                      size="sm"
                      onClick={() => void saveAssignment()}
                      loading={savingAssignment}
                      disabled={
                        !bedId || selectedTherapistIds.length !== reservation.requiredTherapists
                      }
                    >
                      <UserRound className="h-3.5 w-3.5" /> Simpan pilihan
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => void loadAvailability()}>
                      Muat ulang ketersediaan
                    </Button>
                  </div>
                </>
              )}
            </div>
          ) : (
            <div className="rounded-md border border-line bg-bg/40 p-4 text-[12px] text-muted">
              <p className="text-[13px] font-semibold text-fg">Tempat perawatan &amp; terapis</p>
              <p className="mt-1">
                Terapis: {reservation.therapists.map((row) => row.therapist.name).join(", ") || "belum ditugaskan"}
              </p>
              <p>Tempat perawatan: {reservation.bed ? `${reservation.bed.name}${reservation.bed.area ? ` · ${reservation.bed.area}` : ""}` : "belum diatur"}</p>
            </div>
          )}

          {canEdit && reservation.status === "PENDING" ? (
            <div className="rounded-md border border-accent/30 bg-accent-soft/40 px-4 py-3">
              <p className="text-[13px] font-semibold text-fg">Kirim pesan konfirmasi</p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
                Pesan WhatsApp disiapkan otomatis dari data reservasi, treatment, jadwal, tempat perawatan, terapis, dan pembayaran.
                Status tetap Menunggu Konfirmasi sampai Anda menandai konfirmasi setelah pesan dikirim.
              </p>

              {reservation.guestPhone ? (
                <p className="mt-2 text-[11px] text-muted">Nomor tujuan: {reservation.guestPhone}</p>
              ) : (
                <p className="mt-2 rounded border border-danger/20 bg-danger-soft px-3 py-2 text-[11px] text-danger">
                  Nomor WhatsApp pelanggan belum tersedia pada reservasi ini.
                </p>
              )}

              {whatsappMessage ? (
                <Textarea
                  readOnly
                  value={whatsappMessage}
                  rows={9}
                  className="mt-2 bg-surface text-[11px]"
                  aria-label="Pratinjau pesan WhatsApp"
                />
              ) : null}

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  onClick={() => void prepareWhatsapp()}
                  loading={savingAssignment}
                  disabled={
                    !bedId ||
                    selectedTherapistIds.length !== reservation.requiredTherapists ||
                    !reservation.guestPhone
                  }
                >
                  <MessageCircle className="h-3.5 w-3.5" /> Kirim pesan konfirmasi
                </Button>
                {whatsappOpened ? (
                  <Button size="sm" variant="secondary" onClick={() => void recordWhatsappConfirmation()} loading={busy}>
                    <CheckCircle2 className="h-3.5 w-3.5" /> Tandai sudah dikirim &amp; Dikonfirmasi
                  </Button>
                ) : null}
                {whatsappMessage && reservation.guestPhone ? (
                  <a
                    href={`https://wa.me/${whatsappNumber(reservation.guestPhone)}?text=${encodeURIComponent(whatsappMessage)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11px] font-semibold text-brand underline"
                  >
                    Buka WhatsApp lagi
                  </a>
                ) : null}
              </div>
              <p className="mt-2 text-[10px] leading-relaxed text-muted">
                Membuka WhatsApp tidak mengubah status reservasi. Konfirmasi tercatat hanya setelah tombol Tandai
                sudah dikirim &amp; Dikonfirmasi ditekan.
              </p>
            </div>
          ) : null}

          {action === "service" ? (
            <div className="rounded-md border border-accent/30 bg-accent-soft/25 p-4">
              <p className="text-[13px] font-semibold text-fg">Ubah layanan</p>
              <p className="mt-0.5 text-[11px] text-muted">
                Harga, durasi, kebutuhan terapis, dan total tagihan dihitung ulang otomatis dari treatment yang dipilih.
              </p>
              <div className="mt-3 max-w-md">
                <Field label="Layanan / paket" htmlFor="edit-service">
                  <Select id="edit-service" value={serviceId} onChange={(e) => setServiceId(e.target.value)} className="bg-surface">
                    {services.length === 0 ? <option value={serviceId}>{reservation.service.name}</option> : null}
                    {services.map((service) => (
                      <option key={service.id} value={service.id}>
                        {service.name} · {rupiah(service.price)} · {service.durationMinutes} menit
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
              <div className="mt-3 grid gap-2 rounded border border-line bg-surface px-3 py-2 text-[12px] sm:max-w-md">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-muted">Harga per orang</span>
                  <span className="tabular text-fg">
                    {rupiah(services.find((service) => service.id === serviceId)?.price ?? reservation.service.price)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-muted">Jumlah tamu</span>
                  <span className="tabular text-fg">{reservation.guests}</span>
                </div>
                <div className="flex items-center justify-between gap-3 border-t border-line pt-2">
                  <span className="font-semibold text-fg">Total tagihan baru</span>
                  <span className="tabular text-[14px] font-bold text-fg">
                    {rupiah(
                      (services.find((service) => service.id === serviceId)?.price ?? reservation.service.price) *
                        reservation.guests,
                    )}
                  </span>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Button size="sm" onClick={saveService} loading={busy}>
                  <PackageSearch className="h-3.5 w-3.5" /> Simpan treatment
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setAction(null)}>Batal</Button>
              </div>
            </div>
          ) : null}

          {action === "reschedule" ? (
            <div className="rounded-md border border-line bg-bg/40 p-4">
              <p className="text-[13px] font-semibold text-fg">Ubah jadwal</p>
              <p className="mt-0.5 text-[11px] text-muted">Penugasan terapis dan tempat perawatan yang ada akan diperiksa ulang terhadap jadwal baru.</p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <Field label="Tanggal baru" htmlFor="rs-date">
                  <Input id="rs-date" type="date" min={todayISO()} value={newDate} onChange={(e) => setNewDate(e.target.value)} />
                </Field>
                <Field label="Jam mulai (WITA)" htmlFor="rs-time">
                  <Input id="rs-time" type="time" value={newTime} onChange={(e) => setNewTime(e.target.value)} step={900} />
                </Field>
              </div>
              <Button size="sm" className="mt-3" onClick={reschedule} loading={busy}>Simpan jadwal baru</Button>
            </div>
          ) : null}

          {action === "reject" ? (
            <div className="rounded-md border border-danger/25 bg-danger-soft/30 p-4">
              <p className="text-[13px] font-semibold text-fg">Tolak reservasi</p>
              <Field label="Alasan penolakan" htmlFor="reject-reason" required className="mt-2">
                <Textarea
                  id="reject-reason"
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  maxLength={240}
                  placeholder="Mis. jadwal terapis dan tempat perawatan sudah penuh pada waktu tersebut."
                />
              </Field>
              <Button size="sm" variant="danger" className="mt-3" onClick={rejectReservation} loading={busy}>
                Tolak reservasi
              </Button>
            </div>
          ) : null}

          {action === "payment" ? (
            <div className="rounded-md border border-accent/30 bg-accent-soft/25 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[13px] font-semibold text-fg">Pembayaran di lokasi</p>
                  <p className="text-[11px] text-muted">Tidak ada pembayaran online. Catatan ini menjadi sumber laporan penerimaan.</p>
                </div>
                <PaymentBadge status={reservation.paymentStatus} />
              </div>

              <div className="mt-3 rounded border border-line bg-surface">
                <div className="flex items-center justify-between gap-3 border-b border-line px-3 py-2 text-[12px]">
                  <span className="text-fg">{reservation.service.name}</span>
                  <span className="tabular text-muted">{rupiah(reservation.service.price)} × {reservation.guests}</span>
                </div>
                <div className="flex items-center justify-between gap-3 px-3 py-2">
                  <span className="text-[12px] font-semibold text-fg">Total tagihan</span>
                  <span className="tabular text-[15px] font-bold text-fg">{rupiah(reservation.totalAmount)}</span>
                </div>
              </div>

              <div className="mt-3">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">Metode pembayaran</p>
                <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                  {[
                    ["CASH", "Tunai"],
                    ["DEBIT", "Kartu debit"],
                    ["CREDIT", "Kartu kredit"],
                  ].map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setMethod(value as "CASH" | "DEBIT" | "CREDIT")}
                      className={[
                        "h-10 rounded-md border text-[12px] font-semibold transition-colors",
                        method === value
                          ? "border-brand bg-brand text-white"
                          : "border-line bg-surface text-fg hover:border-accent",
                      ].join(" ")}
                      aria-pressed={method === value}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-3 max-w-xs">
                <Field label="Waktu pembayaran (WITA)" htmlFor="pay-at">
                  <Input id="pay-at" type="datetime-local" value={paidAt} onChange={(e) => setPaidAt(e.target.value)} className="bg-surface" />
                </Field>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Button size="sm" onClick={recordPayment} loading={busy}>
                  <CircleDollarSign className="h-3.5 w-3.5" /> Tandai Sudah Dibayar {rupiah(reservation.totalAmount)}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setAction(null)}>Batal</Button>
              </div>
            </div>
          ) : null}

          {action === "delete" ? (
            <div className="rounded-md border border-danger/25 bg-danger-soft/40 p-4">
              <p className="text-[13px] font-semibold text-fg">Hapus reservasi {reservation.code}?</p>
              <p className="mt-1 text-[12px] text-muted">Data reservasi dan riwayat statusnya akan dihapus permanen. Reservasi dengan pembayaran tidak dapat dihapus.</p>
              <div className="mt-3 flex gap-2">
                <Button size="sm" variant="danger" onClick={deleteReservation} loading={busy}>Ya, hapus</Button>
                <Button size="sm" variant="secondary" onClick={() => setAction(null)}>Batal</Button>
              </div>
            </div>
          ) : null}

          {action === "cancel" ? (
            <div className="rounded-md border border-danger/25 bg-danger-soft/30 p-4">
              <p className="text-[13px] font-semibold text-fg">Batalkan reservasi</p>
              <p className="mt-0.5 text-[11px] text-muted">
                Pelanggan akan menerima notifikasi pembatalan beserta alasannya. Reservasi yang sudah dibayar tidak dapat dibatalkan.
              </p>
              <Field label="Alasan pembatalan" htmlFor="cancel-reason" required className="mt-2">
                <Textarea
                  id="cancel-reason"
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  maxLength={240}
                  placeholder="Mis. tamu meminta pembatalan atau jadwal terapis tidak tersedia."
                />
              </Field>
              <Button size="sm" variant="danger" className="mt-3" onClick={cancelReservation} loading={busy}>
                Batalkan reservasi
              </Button>
            </div>
          ) : null}

          {["CONFIRMED", "RESCHEDULED"].includes(reservation.status) ? (
            reservation.paymentStatus === "PAID" ? (
              <div className="rounded-md border border-success/25 bg-success-soft/25 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-[13px] font-semibold text-fg">Layanan selesai</p>
                    <p className="mt-0.5 text-[11px] text-muted">
                      Pembayaran sudah dicatat. Setelah treatment selesai, tandai reservasi sebagai Layanan Selesai.
                    </p>
                  </div>
                  <Button size="sm" variant="success" onClick={completeReservation} loading={busy}>
                    <CheckCircle2 className="h-3.5 w-3.5" /> Tandai Layanan Selesai
                  </Button>
                </div>
              </div>
            ) : (
              <div className="rounded-md border border-warning/30 bg-warning-soft/50 p-4">
                <p className="text-[13px] font-semibold text-[#6f5310]">Pembayaran Belum Dibayar</p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-[#6f5310]/90">
                  Catat pembayaran pelanggan terlebih dahulu. Reservasi baru dapat ditandai Layanan Selesai setelah pembayaran berstatus Sudah Dibayar.
                </p>
              </div>
            )
          ) : null}

          {reservation.status === "COMPLETED" ? (
            <div className="rounded-md border border-line bg-bg/50 px-4 py-3 text-[12px] text-muted">
              Layanan selesai. Status pembayaran: <strong className="text-fg">{reservation.paymentStatus === "PAID" ? "Sudah Dibayar" : "Belum Dibayar"}</strong>.
              Catatan pembayaran dapat dilakukan dari tombol “Catat bayar”.
            </div>
          ) : null}

          {reservation.events && reservation.events.length > 0 ? (
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">Riwayat aktivitas</p>
              <ol className="mt-2 space-y-2.5">
                {reservation.events.map((event) => (
                  <li key={event.id} className="flex gap-2.5 text-[12px]">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                    <div>
                      <p className="text-fg">{event.note ?? event.type}</p>
                      <p className="text-[10px] text-muted">{formatDateTimeID(event.createdAt)} WITA · {event.actorRole === "ADMIN" ? "Admin" : event.actorRole === "CUSTOMER" ? "Pelanggan" : event.actorRole === "SYSTEM" ? "Sistem" : event.actorRole}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          ) : null}
        </div>
      ) : null}
    </Modal>
  );
}

function ReservationFlow({ reservation }: { reservation: Reservation }) {
  const adminConfirmed = ["CONFIRMED", "RESCHEDULED", "COMPLETED"].includes(reservation.status);
  const paid = reservation.paymentStatus === "PAID";
  const complete = reservation.status === "COMPLETED";
  const stopped = ["REJECTED", "CANCELLED"].includes(reservation.status);
  const therapists = reservation.therapists.map((t) => t.therapist.name).join(", ");

  const steps = [
    { label: "Permintaan Diterima", done: true, active: reservation.status === "PENDING" },
    { label: "Dikonfirmasi Admin", done: adminConfirmed, active: reservation.status === "PENDING" },
    { label: "Pembayaran", done: paid, active: adminConfirmed && !paid && !complete },
    { label: "Layanan Selesai", done: complete, active: adminConfirmed && paid && !complete },
  ];

  const customerInfo = (() => {
    if (reservation.status === "PENDING") {
      return "Menunggu Konfirmasi. Reservasi sudah diterima dan sedang menunggu konfirmasi admin; jadwal belum menjadi jadwal pasti.";
    }
    if (adminConfirmed) {
      return `Dikonfirmasi. ${formatDateID(reservation.date)}, ${minutesToHHMM(reservation.startMinute)}–${minutesToHHMM(reservation.endMinute)} WITA. Terapis: ${therapists || "belum diatur"}. Tempat perawatan: ${reservation.bed?.name ?? "belum diatur"}.`;
    }
    if (reservation.status === "REJECTED") {
      return `Ditolak. Alasan: ${reservation.rejectionReason || "tidak disebutkan"}.`;
    }
    return `Dibatalkan. Alasan: ${reservation.cancelReason || "tidak disebutkan"}.`;
  })();

  const confirmationInfo = (() => {
    if (reservation.status === "PENDING") {
      return "Status masih Menunggu Konfirmasi. Pilih tempat perawatan & terapis, kirim pesan WhatsApp, lalu tandai konfirmasi.";
    }
    if (adminConfirmed) {
      return "Dikonfirmasi. Pesan konfirmasi dikirim ke pelanggan melalui WhatsApp.";
    }
    if (reservation.status === "REJECTED" || reservation.status === "CANCELLED") {
      return "Reservasi tidak dikonfirmasi.";
    }
    return "Belum ada catatan konfirmasi WhatsApp.";
  })();

  return (
    <div className="rounded-md border border-line bg-bg/40 p-3.5">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
        {steps.map((step, index) => (
          <div key={step.label} className="flex items-center gap-1.5">
            <span
              className={[
                "flex h-5 w-5 items-center justify-center rounded-full border text-[9px] font-bold",
                step.done
                  ? "border-success bg-success text-white"
                  : step.active
                    ? "border-accent bg-accent-soft text-brand"
                    : "border-line bg-surface text-muted",
              ].join(" ")}
            >
              {step.done ? <Check className="h-3 w-3" /> : index + 1}
            </span>
            <span className={`text-[10px] font-semibold ${step.done ? "text-success" : step.active ? "text-brand" : "text-muted"}`}>
              {step.label}
            </span>
            {index < steps.length - 1 ? <span className="mx-1 h-px w-4 bg-line sm:w-8" /> : null}
          </div>
        ))}
        {stopped ? (
          <span className="rounded-full border border-danger/20 bg-danger-soft px-2 py-0.5 text-[9px] font-semibold text-danger">
            {reservationStatus(reservation.status).label}
          </span>
        ) : null}
      </div>

      <div className="mt-3 grid gap-2 sm:grid-cols-[1.4fr_1fr]">
        <div className="rounded border border-line bg-surface px-3 py-2">
          <p className="text-[9px] font-semibold uppercase tracking-[0.1em] text-muted">
            Informasi yang dilihat pelanggan
          </p>
          <p className="mt-0.5 text-[11px] leading-relaxed text-fg">{customerInfo}</p>
          <p className="mt-1 text-[9px] text-muted">
            Tampil pada halaman lacak, akun pelanggan, dan notifikasi dalam aplikasi.
          </p>
        </div>
        <div className="rounded border border-line bg-surface px-3 py-2">
          <p className="text-[9px] font-semibold uppercase tracking-[0.1em] text-muted">Konfirmasi WhatsApp</p>
          <p className="mt-0.5 text-[11px] leading-relaxed text-fg">{confirmationInfo}</p>
        </div>
      </div>
    </div>
  );
}

function localDateTimeValue() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Makassar",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date());
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "00";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}
