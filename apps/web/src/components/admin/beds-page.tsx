"use client";

import { useCallback, useEffect, useState } from "react";
import { BedDouble, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/dialog";
import { EmptyState, ErrorState, PageHeader } from "@/components/ui/feedback";
import { Badge } from "@/components/ui/status-badge";
import { AdminCard, TableShell, Td, Th } from "@/components/admin/ui";
import { apiFetch, errorMessage } from "@/lib/api-client";
import type { Bed } from "@/lib/types";
import { minutesToHHMM } from "@/lib/utils";

export function BedsPage() {
  const [beds, setBeds] = useState<Bed[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Bed | null>(null);
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<{ beds: Bed[] }>("/api/admin/beds");
      setBeds(data.beds);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const unavailableCount = beds.filter((bed) => bed.current).length;
  const availableCount = beds.length - unavailableCount;

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Master data"
        title="Tempat perawatan & kapasitas ruang"
        description="Semua tempat perawatan tercatat sebagai fasilitas. Status dihitung dari pemakaian saat ini."
        actions={<Button onClick={() => setCreating(true)}><Plus className="h-4 w-4" /> Tambah tempat perawatan</Button>}
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-md border border-line bg-surface px-4 py-3">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">Total tempat perawatan</p>
          <p className="tabular mt-1 font-serif text-2xl font-bold text-fg">{beds.length}</p>
        </div>
        <div className="rounded-md border border-line bg-surface px-4 py-3">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">Tersedia</p>
          <p className="tabular mt-1 font-serif text-2xl font-bold text-success">{availableCount}</p>
        </div>
        <div className="rounded-md border border-line bg-surface px-4 py-3">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">Tidak tersedia</p>
          <p className="tabular mt-1 font-serif text-2xl font-bold text-warning">{unavailableCount}</p>
        </div>
      </div>

      <AdminCard title={`Daftar tempat perawatan (${beds.length})`} description="Status pemakaian dihitung dari reservasi aktif saat ini." bodyClassName="px-0 py-0 sm:px-0">
        {error ? <div className="p-4"><ErrorState message={error} onRetry={load} /></div> : null}
        {loading ? (
          <div className="space-y-2 p-4">{Array.from({ length: 3 }).map((_, i) => <div key={i} className="skeleton h-12 rounded" />)}</div>
        ) : beds.length === 0 ? (
          <EmptyState icon={BedDouble} title="Belum ada tempat perawatan" description="Tambahkan tempat perawatan agar reservasi dapat dikonfirmasi." action={<Button onClick={() => setCreating(true)}>Tambah tempat perawatan</Button>} />
        ) : (
          <TableShell>
            <thead>
              <tr>
                <Th>Nama tempat perawatan</Th>
                <Th>Area</Th>
                <Th>Status</Th>
                <Th>Pemakaian saat ini</Th>
                <Th className="text-right">Aksi</Th>
              </tr>
            </thead>
            <tbody>
              {beds.map((bed) => (
                <tr key={bed.id}>
                  <Td><p className="font-medium text-fg">{bed.name}</p></Td>
                  <Td className="text-[12px] text-muted">{bed.area || "—"}</Td>
                  <Td>
                    <Badge tone={bed.current ? "warning" : "success"}>
                      {bed.current ? "Tidak tersedia" : "Tersedia"}
                    </Badge>
                  </Td>
                  <Td>
                    {bed.current ? (
                      <div className="text-[12px]">
                        <p className="text-fg">{bed.current.guestName}</p>
                        <p className="text-[11px] text-muted">
                          {bed.current.service.name} · {minutesToHHMM(bed.current.startMinute)}–{minutesToHHMM(bed.current.endMinute)}
                        </p>
                      </div>
                    ) : (
                      <span className="text-[11px] text-muted">Tidak ada reservasi aktif</span>
                    )}
                  </Td>
                  <Td className="text-right">
                    <Button size="sm" variant="secondary" onClick={() => setEditing(bed)} aria-label={`Ubah ${bed.name}`}>
                      <Pencil className="h-3.5 w-3.5" /> Edit
                    </Button>
                  </Td>
                </tr>
              ))}
            </tbody>
          </TableShell>
        )}
      </AdminCard>

      <BedModal
        open={creating || !!editing}
        bed={editing}
        onClose={() => { setCreating(false); setEditing(null); }}
        onSaved={async () => { setCreating(false); setEditing(null); await load(); }}
      />
    </div>
  );
}

function BedModal({
  open,
  bed,
  onClose,
  onSaved,
}: {
  open: boolean;
  bed: Bed | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState("");
  const [area, setArea] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (bed) {
      setName(bed.name);
      setArea(bed.area);
    } else {
      setName("");
      setArea("");
    }
  }, [open, bed]);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const body = { name, area };
      if (bed) {
        await apiFetch(`/api/admin/beds/${bed.id}`, { method: "PATCH", body: JSON.stringify(body) });
        toast.success("Tempat perawatan diperbarui.");
      } else {
        await apiFetch("/api/admin/beds", { method: "POST", body: JSON.stringify(body) });
        toast.success("Tempat perawatan ditambahkan.");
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
      title={bed ? "Edit tempat perawatan" : "Tambah tempat perawatan"}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Batal</Button>
          <Button type="submit" form="bed-form" loading={saving}>Simpan</Button>
        </>
      }
    >
      <form id="bed-form" onSubmit={save} className="space-y-3">
        {error ? <div role="alert" className="rounded-md border border-danger/25 bg-danger-soft/60 px-3 py-2 text-[12px] text-danger">{error}</div> : null}
        <Field label="Nama tempat perawatan" htmlFor="b-name" required>
          <Input id="b-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Mis. Tempat Perawatan 4" required />
        </Field>
        <Field label="Area / ruang (opsional)" htmlFor="b-area">
          <Input id="b-area" value={area} onChange={(e) => setArea(e.target.value)} placeholder="Mis. Garden / Private" />
        </Field>
      </form>
    </Modal>
  );
}
