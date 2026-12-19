"use client";

import { useCallback, useEffect, useState } from "react";
import { Flower2, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/input";
import { ConfirmDialog, Modal } from "@/components/ui/dialog";
import { EmptyState, ErrorState, PageHeader } from "@/components/ui/feedback";
import { Badge } from "@/components/ui/status-badge";
import { AdminCard, TableShell, Td, Th } from "@/components/admin/ui";
import { apiFetch, errorMessage } from "@/lib/api-client";
import type { Service } from "@/lib/types";
import { durationLabel, nominal } from "@/lib/utils";

export function ServicesPage() {
  const [services, setServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Service | null>(null);
  const [creating, setCreating] = useState(false);
  const [deactivate, setDeactivate] = useState<Service | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<{ services: Service[] }>("/api/admin/services");
      setServices(data.services);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function deactivateService() {
    if (!deactivate) return;
    try {
      const res = await apiFetch<{ message: string }>(`/api/admin/services/${deactivate.id}`, { method: "DELETE" });
      toast.success(res.message);
      setDeactivate(null);
      await load();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  async function reactivate(service: Service) {
    try {
      await apiFetch(`/api/admin/services/${service.id}`, {
        method: "PATCH",
        body: JSON.stringify({ isActive: true }),
      });
      toast.success("Layanan diaktifkan kembali.");
      await load();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Master data"
        title="Layanan & paket"
        description="Atur harga, durasi, dan jumlah terapis yang dibutuhkan tiap treatment."
        actions={<Button onClick={() => setCreating(true)}><Plus className="h-4 w-4" /> Tambah layanan</Button>}
      />

      <AdminCard title={`Daftar layanan (${services.length})`} description="Durasi menentukan lama terapis dan tempat perawatan terpakai." bodyClassName="px-0 py-0 sm:px-0">
        {error ? <div className="p-4"><ErrorState message={error} onRetry={load} /></div> : null}
        {loading ? (
          <div className="space-y-2 p-4">{Array.from({ length: 6 }).map((_, i) => <div key={i} className="skeleton h-11 rounded" />)}</div>
        ) : services.length === 0 ? (
          <EmptyState icon={Flower2} title="Belum ada layanan" description="Tambahkan treatment pertama." action={<Button onClick={() => setCreating(true)}>Tambah layanan</Button>} />
        ) : (
          <TableShell>
            <thead>
              <tr>
                <Th>Nama</Th>
                <Th>Tipe</Th>
                <Th>Harga / orang</Th>
                <Th>Durasi</Th>
                <Th>Terapis</Th>
                <Th>Reservasi</Th>
                <Th>Status</Th>
                <Th className="text-right">Aksi</Th>
              </tr>
            </thead>
            <tbody>
              {services.map((service) => (
                <tr key={service.id} className={service.isActive ? "" : "bg-bg/50 text-muted"}>
                  <Td>
                    <p className="font-medium text-fg">{service.name}</p>
                    <p className="mt-0.5 line-clamp-1 max-w-[320px] text-[11px] text-muted">{service.description}</p>
                  </Td>
                  <Td>
                    <Badge tone={service.category === "PACKAGE" ? "info" : "neutral"}>
                      {service.category === "PACKAGE" ? "Paket" : "Layanan"}
                    </Badge>
                  </Td>
                  <Td className="tabular">{nominal(service.price)}</Td>
                  <Td className="text-[12px] text-muted">{durationLabel(service.durationMinutes)}</Td>
                  <Td className="tabular text-[12px]">{service.requiredTherapists}</Td>
                  <Td className="tabular text-[12px] text-muted">{service._count?.reservations ?? 0}</Td>
                  <Td>
                    <Badge tone={service.isActive ? "success" : "neutral"}>{service.isActive ? "Aktif" : "Nonaktif"}</Badge>
                  </Td>
                  <Td className="text-right">
                    <div className="flex justify-end gap-1">
                      <Button size="sm" variant="secondary" onClick={() => setEditing(service)} aria-label={`Edit ${service.name}`}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      {service.isActive ? (
                        <Button size="sm" variant="dangerGhost" onClick={() => setDeactivate(service)} aria-label={`Nonaktifkan ${service.name}`}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      ) : (
                        <Button size="sm" variant="outline" onClick={() => reactivate(service)}>Aktifkan</Button>
                      )}
                    </div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </TableShell>
        )}
      </AdminCard>

      <ServiceModal
        open={creating || !!editing}
        service={editing}
        onClose={() => { setCreating(false); setEditing(null); }}
        onSaved={async () => { setCreating(false); setEditing(null); await load(); }}
      />

      <ConfirmDialog
        open={!!deactivate}
        onOpenChange={(open) => !open && setDeactivate(null)}
        title="Nonaktifkan layanan?"
        description={`${deactivate?.name ?? "Layanan"} tidak akan muncul pada form reservasi pelanggan. Riwayat reservasi tetap tersimpan.`}
        confirmLabel="Nonaktifkan"
        onConfirm={deactivateService}
      />
    </div>
  );
}

function ServiceModal({
  open,
  service,
  onClose,
  onSaved,
}: {
  open: boolean;
  service: Service | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<"SERVICE" | "PACKAGE">("SERVICE");
  const [price, setPrice] = useState(100000);
  const [duration, setDuration] = useState(60);
  const [therapists, setTherapists] = useState(1);
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (service) {
      setName(service.name);
      setDescription(service.description);
      setCategory(service.category);
      setPrice(service.price);
      setDuration(service.durationMinutes);
      setTherapists(service.requiredTherapists);
      setIsActive(service.isActive);
    } else {
      setName("");
      setDescription("");
      setCategory("SERVICE");
      setPrice(100000);
      setDuration(60);
      setTherapists(1);
      setIsActive(true);
    }
  }, [open, service]);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const body = {
        name,
        description,
        category,
        price: Number(price),
        durationMinutes: Number(duration),
        requiredTherapists: Number(therapists),
        isActive,
      };
      if (service) {
        await apiFetch(`/api/admin/services/${service.id}`, { method: "PATCH", body: JSON.stringify(body) });
        toast.success("Layanan diperbarui.");
      } else {
        await apiFetch("/api/admin/services", { method: "POST", body: JSON.stringify(body) });
        toast.success("Layanan ditambahkan.");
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
      title={service ? "Edit layanan" : "Tambah layanan / paket"}
      description="Harga per orang. Durasi dan jumlah terapis dipakai saat validasi jadwal."
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Batal</Button>
          <Button type="submit" form="service-form" loading={saving}>Simpan</Button>
        </>
      }
    >
      <form id="service-form" onSubmit={save} className="space-y-3">
        {error ? <div role="alert" className="rounded-md border border-danger/25 bg-danger-soft/60 px-3 py-2 text-[12px] text-danger">{error}</div> : null}
        <Field label="Nama layanan / paket" htmlFor="s-name" required>
          <Input id="s-name" value={name} onChange={(e) => setName(e.target.value)} required />
        </Field>
        <Field label="Deskripsi" htmlFor="s-desc">
          <Textarea id="s-desc" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} className="min-h-20" />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Tipe" htmlFor="s-cat" required>
            <Select id="s-cat" value={category} onChange={(e) => setCategory(e.target.value as "SERVICE" | "PACKAGE")}>
              <option value="SERVICE">Layanan tunggal</option>
              <option value="PACKAGE">Paket</option>
            </Select>
          </Field>
          <Field label="Harga per orang (Rp)" htmlFor="s-price" required>
            <Input id="s-price" type="number" min={0} step={50000} value={price} onChange={(e) => setPrice(Number(e.target.value))} required />
          </Field>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Durasi (menit)" htmlFor="s-duration" required>
            <Input id="s-duration" type="number" min={15} max={480} step={15} value={duration} onChange={(e) => setDuration(Number(e.target.value))} required />
          </Field>
          <Field label="Jumlah terapis dibutuhkan" htmlFor="s-therapists" required hint="Four Hands = 2 terapis.">
            <Select id="s-therapists" value={therapists} onChange={(e) => setTherapists(Number(e.target.value))}>
              {[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n} terapis</option>)}
            </Select>
          </Field>
        </div>
        <Checkbox label="Aktif dan tampil di form pelanggan" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
      </form>
    </Modal>
  );
}
