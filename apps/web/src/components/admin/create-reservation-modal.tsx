"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/dialog";
import { apiFetch, errorMessage } from "@/lib/api-client";
import type { Reservation, Service } from "@/lib/types";
import { minutesToHHMM, todayISO } from "@/lib/utils";

export function CreateReservationModal({
  open,
  onClose,
  onCreated,
  initialDate,
  initialMinute,
  initialName = "",
  initialPhone = "",
  initialServiceId,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (reservation: Reservation) => void;
  initialDate?: string;
  initialMinute?: number;
  initialName?: string;
  initialPhone?: string;
  initialServiceId?: string;
}) {
  const [services, setServices] = useState<Service[]>([]);
  const [serviceId, setServiceId] = useState("");
  const [name, setName] = useState(initialName);
  const [phone, setPhone] = useState(initialPhone);
  const [email, setEmail] = useState("");
  const [date, setDate] = useState(initialDate ?? todayISO());
  const [time, setTime] = useState(minutesToHHMM(initialMinute ?? 9 * 60));
  const [guests, setGuests] = useState(1);
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setDate(initialDate ?? todayISO());
    setTime(minutesToHHMM(initialMinute ?? 9 * 60));
    setName(initialName);
    setPhone(initialPhone);
    setNotes("");
    setGuests(1);
    apiFetch<{ services: Service[] }>("/api/services")
      .then((data) => {
        setServices(data.services);
        setServiceId(initialServiceId || data.services[0]?.id || "");
      })
      .catch((err) => setError(errorMessage(err)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const timeOptions = useMemo(() => {
    const values: number[] = [];
    for (let m = 6 * 60; m <= 22 * 60; m += 30) values.push(m);
    if (initialMinute != null && !values.includes(initialMinute)) {
      values.push(initialMinute);
      values.sort((a, b) => a - b);
    }
    return values;
  }, [initialMinute]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const [hour, minute] = time.split(":").map(Number);
      const response = await apiFetch<{ reservation: Reservation }>("/api/admin/reservations", {
        method: "POST",
        body: JSON.stringify({
          name,
          phone,
          email,
          serviceId,
          date,
          startMinute: hour * 60 + minute,
          guests,
          notes,
          confirmNow: false,
        }),
      });
      toast.success("Reservasi walk-in ditambahkan. Status Menunggu Konfirmasi.");
      onCreated(response.reservation);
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
      title="Input reservasi"
      description="Untuk tamu walk-in atau telepon. Status awal Menunggu Konfirmasi."
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Batal</Button>
          <Button loading={saving} type="submit" form="create-reservation">
            Simpan reservasi
          </Button>
        </>
      }
    >
      <form id="create-reservation" onSubmit={submit} className="space-y-4">
        {error ? <div role="alert" className="rounded-md border border-danger/25 bg-danger-soft/60 px-3 py-2 text-[12px] text-danger">{error}</div> : null}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Nama tamu" htmlFor="cr-name" required>
            <Input id="cr-name" value={name} onChange={(e) => setName(e.target.value)} required />
          </Field>
          <Field label="No. telepon" htmlFor="cr-phone" required>
            <Input id="cr-phone" value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" required />
          </Field>
        </div>
        <Field label="Email (opsional)" htmlFor="cr-email">
          <Input id="cr-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label="Treatment" htmlFor="cr-service" required>
          <Select id="cr-service" value={serviceId} onChange={(e) => setServiceId(e.target.value)} required>
            {services.map((s) => (
              <option key={s.id} value={s.id}>{s.name} · {s.durationMinutes} menit</option>
            ))}
          </Select>
        </Field>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Tanggal" htmlFor="cr-date" required>
            <Input id="cr-date" type="date" min={todayISO()} value={date} onChange={(e) => setDate(e.target.value)} required />
          </Field>
          <Field label="Jam (WITA)" htmlFor="cr-time" required>
            <Select id="cr-time" value={time} onChange={(e) => setTime(e.target.value)}>
              {timeOptions.map((value) => <option key={value} value={minutesToHHMM(value)}>{minutesToHHMM(value)}</option>)}
            </Select>
          </Field>
          <Field label="Tamu" htmlFor="cr-guests" required>
            <Select id="cr-guests" value={guests} onChange={(e) => setGuests(Number(e.target.value))}>
              {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n} orang</option>)}
            </Select>
          </Field>
        </div>
        <Field label="Catatan (opsional)" htmlFor="cr-notes">
          <Textarea id="cr-notes" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} />
        </Field>
      </form>
    </Modal>
  );
}
