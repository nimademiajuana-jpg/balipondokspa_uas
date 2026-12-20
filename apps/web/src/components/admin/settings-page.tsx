"use client";

import { useCallback, useEffect, useState } from "react";
import { Info, Save, ServerCog, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input } from "@/components/ui/input";
import { ErrorState, PageHeader } from "@/components/ui/feedback";
import { AdminCard } from "@/components/admin/ui";
import { apiFetch, errorMessage } from "@/lib/api-client";
import type { Settings } from "@/lib/types";
import { hhmmToMinutes, minutesToHHMM } from "@/lib/utils";

export function SettingsPage() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [spaName, setSpaName] = useState("");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [mapsUrl, setMapsUrl] = useState("");
  const [openTime, setOpenTime] = useState("06:00");
  const [closeTime, setCloseTime] = useState("23:00");
  const [buffer, setBuffer] = useState(15);
  const [cutoffTbd, setCutoffTbd] = useState(true);
  const [cutoffHours, setCutoffHours] = useState<number | "">("");
  const [demoMode, setDemoMode] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<{ settings: Settings }>("/api/admin/settings");
      const s = data.settings;
      setSettings(s);
      setSpaName(s.spaName);
      setAddress(s.address);
      setPhone(s.phone);
      setEmail(s.email);
      setMapsUrl(s.mapsUrl);
      setOpenTime(minutesToHHMM(s.openMinute));
      setCloseTime(minutesToHHMM(s.closeMinute));
      setBuffer(s.bufferMinutes);
      setCutoffTbd(s.cancellationCutoffHours == null);
      setCutoffHours(s.cancellationCutoffHours ?? "");
      setDemoMode(s.demoMode);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!cutoffTbd && (cutoffHours === "" || Number(cutoffHours) < 0)) {
      toast.error("Isi jumlah jam batas pembatalan, atau centang \"Belum diatur\".");
      return;
    }
    setSaving(true);
    try {
      const data = await apiFetch<{ settings: Settings }>("/api/admin/settings", {
        method: "PATCH",
        body: JSON.stringify({
          spaName,
          address,
          phone,
          email,
          mapsUrl,
          openMinute: hhmmToMinutes(openTime),
          closeMinute: hhmmToMinutes(closeTime),
          bufferMinutes: Number(buffer),
          cancellationCutoffHours: cutoffTbd ? null : Number(cutoffHours),
          demoMode,
        }),
      });
      setSettings(data.settings);
      toast.success("Pengaturan disimpan.");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Sistem"
        title="Pengaturan"
        description="Identitas spa, jam operasional, jeda perawatan, dan kebijakan pembatalan."
      />

      {error ? <ErrorState message={error} onRetry={load} /> : null}

      {loading ? (
        <div className="space-y-3">{Array.from({ length: 3 }).map((_, i) => <div key={i} className="skeleton h-32 rounded-md" />)}</div>
      ) : (
        <form onSubmit={save} className="grid gap-4 lg:grid-cols-[1.35fr_0.65fr]">
          <div className="space-y-4">
            <AdminCard title="Identitas & kontak" description="Tampil pada halaman pelanggan dan footer.">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Nama spa" htmlFor="st-name" required>
                  <Input id="st-name" value={spaName} onChange={(e) => setSpaName(e.target.value)} required />
                </Field>
                <Field label="Telepon" htmlFor="st-phone">
                  <Input id="st-phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
                </Field>
                <Field label="Email" htmlFor="st-email">
                  <Input id="st-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
                </Field>
                <Field label="URL peta (opsional)" htmlFor="st-maps">
                  <Input id="st-maps" value={mapsUrl} onChange={(e) => setMapsUrl(e.target.value)} placeholder="https://maps.google.com/…" />
                </Field>
                <Field label="Alamat" htmlFor="st-address" className="sm:col-span-2">
                  <Input id="st-address" value={address} onChange={(e) => setAddress(e.target.value)} />
                </Field>
              </div>
            </AdminCard>

            <AdminCard title="Jam operasional" description="Reservasi harus berada di dalam rentang jam ini.">
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Jam buka (WITA)" htmlFor="st-open" required>
                  <Input id="st-open" type="time" value={openTime} onChange={(e) => setOpenTime(e.target.value)} required />
                </Field>
                <Field label="Jam tutup (WITA)" htmlFor="st-close" required>
                  <Input id="st-close" type="time" value={closeTime} onChange={(e) => setCloseTime(e.target.value)} required />
                </Field>
                <Field label="Jeda antar perawatan (menit)" htmlFor="st-buffer" required hint="Dipakai saat memeriksa benturan jadwal.">
                  <Input id="st-buffer" type="number" min={0} max={120} value={buffer} onChange={(e) => setBuffer(Number(e.target.value))} required />
                </Field>
              </div>
            </AdminCard>

            <AdminCard title="Kebijakan pembatalan" description="Batas waktu pembatalan otomatis. Jika belum diatur, tidak ada batas otomatis.">
              <Checkbox
                label="Belum diatur — tanpa batas otomatis"
                description="Bila aktif, pelanggan dapat membatalkan sendiri sebelum jadwal dimulai selama belum dibayar."
                checked={cutoffTbd}
                onChange={(e) => setCutoffTbd(e.target.checked)}
              />
              {!cutoffTbd ? (
                <div className="mt-3 max-w-xs">
                  <Field label="Batas pembatalan (jam sebelum jadwal)" htmlFor="st-cutoff" required>
                    <Input
                      id="st-cutoff"
                      type="number"
                      min={0}
                      max={720}
                      value={cutoffHours}
                      onChange={(e) => setCutoffHours(e.target.value === "" ? "" : Number(e.target.value))}
                      placeholder="Contoh: 24"
                    />
                  </Field>
                  <p className="mt-1.5 text-[11px] text-muted">
                    Nilai ini berlaku setelah disimpan.
                  </p>
                </div>
              ) : null}
            </AdminCard>

            <AdminCard title="Mode demo" description="Menandai bahwa data pada sistem adalah data contoh.">
              <Checkbox
                label="Aktifkan penanda data demo"
                description="Tampilkan keterangan data demo pada antarmuka. Tidak memengaruhi logika reservasi."
                checked={demoMode}
                onChange={(e) => setDemoMode(e.target.checked)}
              />
            </AdminCard>

            <div className="flex justify-end">
              <Button type="submit" loading={saving}>
                <Save className="h-4 w-4" /> Simpan pengaturan
              </Button>
            </div>
          </div>

          <div className="space-y-4">
            <AdminCard title="Status konfigurasi" description="Lingkungan pengembangan lokal">
              <div className="space-y-3 text-[12px] leading-relaxed text-muted">
                <p className="flex items-start gap-2"><ServerCog className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
                  <span><strong className="text-fg">Database:</strong> PostgreSQL 17 portable pada port 55432 (skema mendukung PostgreSQL 16+).</span>
                </p>
                <p className="flex items-start gap-2"><Info className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
                  <span><strong className="text-fg">Auth:</strong> sesi lokal (bcrypt + cookie HttpOnly). Clerk v6 belum aktif karena kredensial belum tersedia.</span>
                </p>
                <p className="flex items-start gap-2"><Info className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
                  <span><strong className="text-fg">Notifikasi:</strong> notifikasi dalam aplikasi aktif untuk admin dan member. WhatsApp/SMS/email belum dikonfigurasi.</span>
                </p>
                <p className="flex items-start gap-2"><ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
                  <span><strong className="text-fg">Pembayaran:</strong> hanya pencatatan di lokasi. Tidak ada pembayaran online.</span>
                </p>
              </div>
            </AdminCard>

            <AdminCard title="Catatan operasional">
              <ul className="space-y-2 text-[12px] leading-relaxed text-muted">
                <li>Reservasi baru selalu berstatus Menunggu Konfirmasi.</li>
                <li>Penentuan terapis dan tempat perawatan dilakukan admin.</li>
                <li>Reservasi ditolak/dibatalkan tidak memblokir jadwal.</li>
                <li>Treatment empat tangan membutuhkan dua terapis.</li>
                <li>Backup database: hentikan layanan, salin folder <code className="rounded bg-bg px-1">.runtime/pgdata</code>.</li>
              </ul>
            </AdminCard>
          </div>
        </form>
      )}
    </div>
  );
}
