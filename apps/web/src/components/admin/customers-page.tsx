"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  CalendarPlus,
  ChevronRight,
  CreditCard,
  MessageSquarePlus,
  Phone,
  Search,
  Sparkles,
  StickyNote,
  Trash2,
  UserRound,
  Users,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { EmptyState, ErrorState, PageHeader } from "@/components/ui/feedback";
import { Badge, PaymentBadge, StatusBadge } from "@/components/ui/status-badge";
import { ReservationDetailModal } from "@/components/admin/reservation-detail";
import { CreateReservationModal } from "@/components/admin/create-reservation-modal";
import { apiFetch, errorMessage } from "@/lib/api-client";
import { PAYMENT_METHOD } from "@/lib/status";
import type { CustomerDetail, CustomerSummary, Reservation } from "@/lib/types";
import { COUNTRY_NAMES } from "@/lib/countries";
import {
  formatDateTimeID,
  formatShortDateID,
  minutesToHHMM,
  nominal,
  relativeDate,
  rupiah,
} from "@/lib/utils";

type Tab = "activity" | "payments" | "treatments" | "notes";

const TABS: { id: Tab; label: string }[] = [
  { id: "activity", label: "Aktivitas" },
  { id: "payments", label: "Pembayaran" },
  { id: "treatments", label: "Treatment" },
  { id: "notes", label: "Catatan" },
];

export function CustomersPage() {
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [customers, setCustomers] = useState<CustomerSummary[]>([]);
  const [summary, setSummary] = useState({ total: 0, members: 0, guests: 0, totalPaid: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedPhone, setSelectedPhone] = useState<string | null>(null);
  const [detail, setDetail] = useState<CustomerDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [tab, setTab] = useState<Tab>("activity");
  const [noteBody, setNoteBody] = useState("");
  const [savingNote, setSavingNote] = useState(false);
  const [nationality, setNationality] = useState("");
  const [savingNationality, setSavingNationality] = useState(false);
  const [reservationDetail, setReservationDetail] = useState<Reservation | null>(null);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const query = debounced ? `?search=${encodeURIComponent(debounced)}` : "";
      const data = await apiFetch<{
        customers: CustomerSummary[];
        summary: { total: number; members: number; guests: number; totalPaid: number };
      }>(`/api/admin/customers${query}`);
      setCustomers(data.customers);
      setSummary(data.summary);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [debounced]);

  useEffect(() => {
    void load();
  }, [load]);

  const loadDetail = useCallback(async (phone: string) => {
    setDetailLoading(true);
    try {
      const data = await apiFetch<{ customer: CustomerDetail }>(
        `/api/admin/customers/detail?phone=${encodeURIComponent(phone)}`,
      );
      setDetail(data.customer);
      setNationality(data.customer.profile?.nationality ?? "");
    } catch (err) {
      toast.error(errorMessage(err));
      setDetail(null);
    } finally {
      setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    if (selectedPhone) void loadDetail(selectedPhone);
  }, [selectedPhone, loadDetail]);

  async function addNote(event: React.FormEvent) {
    event.preventDefault();
    if (!detail || noteBody.trim().length < 2) {
      toast.error("Tulis catatan minimal 2 karakter.");
      return;
    }
    setSavingNote(true);
    try {
      await apiFetch(`/api/admin/customers/${detail.phone}/notes`, {
        method: "POST",
        body: JSON.stringify({ body: noteBody.trim() }),
      });
      setNoteBody("");
      toast.success("Catatan ditambahkan.");
      await loadDetail(detail.phone);
      await load();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSavingNote(false);
    }
  }

  async function saveNationality() {
    if (!detail || !detail.isMember) return;
    setSavingNationality(true);
    try {
      await apiFetch(`/api/admin/customers/${detail.phone}`, {
        method: "PATCH",
        body: JSON.stringify({ nationality }),
      });
      toast.success("Kewarganegaraan diperbarui.");
      setDetail((current) =>
        current
          ? {
              ...current,
              profile: current.profile
                ? { ...current.profile, nationality }
                : { nationality, dateOfBirth: null, gender: null },
            }
          : current,
      );
      await load();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSavingNationality(false);
    }
  }

  async function deleteNote(id: string) {
    if (!detail) return;
    try {
      await apiFetch(`/api/admin/customer-notes/${id}`, { method: "DELETE" });
      toast.success("Catatan dihapus.");
      await loadDetail(detail.phone);
      await load();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Relasi pelanggan"
        title="Pelanggan"
        description="Satu riwayat terpusat untuk member dan tamu: reservasi, layanan, pembayaran, dan catatan admin."
        actions={
          <Button
            onClick={() => setCreating(true)}
            disabled={!detail}
            title={!detail ? "Pilih pelanggan terlebih dahulu" : undefined}
          >
            <CalendarPlus className="h-4 w-4" /> Reservasi untuk pelanggan
          </Button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-md border border-line bg-surface px-4 py-3">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">Total pelanggan</p>
          <p className="tabular mt-1 font-serif text-2xl font-bold text-fg">{summary.total}</p>
          <p className="text-[10px] text-muted">{summary.members} member · {summary.guests} tamu tanpa akun</p>
        </div>
        <div className="rounded-md border border-line bg-surface px-4 py-3">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">Pembayaran tercatat</p>
          <p className="tabular mt-1 font-serif text-2xl font-bold text-success">{rupiah(summary.totalPaid)}</p>
          <p className="text-[10px] text-muted">Dari seluruh riwayat pelanggan</p>
        </div>
        <div className="rounded-md border border-line bg-surface px-4 py-3">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">Sedang ditampilkan</p>
          <p className="tabular mt-1 font-serif text-2xl font-bold text-fg">{customers.length}</p>
          <p className="text-[10px] text-muted">Hasil pencarian</p>
        </div>
      </div>

      {error ? <ErrorState message={error} onRetry={load} /> : null}

      <div className="grid gap-4 lg:grid-cols-[340px_1fr]">
        <section className={`overflow-hidden rounded-md border border-line bg-surface ${selectedPhone ? "hidden lg:block" : ""}`}>
          <div className="border-b border-line p-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama, telepon, email…"
                className="pl-9"
                aria-label="Cari pelanggan"
              />
            </div>
          </div>

          <div className="max-h-[calc(100vh-330px)] overflow-y-auto">
            {loading ? (
              <div className="space-y-2 p-3">
                {Array.from({ length: 6 }).map((_, index) => <div key={index} className="skeleton h-16 rounded" />)}
              </div>
            ) : customers.length === 0 ? (
              <EmptyState
                icon={Users}
                title={debounced ? "Pelanggan tidak ditemukan" : "Belum ada pelanggan"}
                description={debounced ? "Coba nama atau nomor lain." : "Data pelanggan muncul dari reservasi dan akun."}
              />
            ) : (
              <ul className="divide-y divide-line">
                {customers.map((customer) => {
                  const active = selectedPhone === customer.phone;
                  return (
                    <li key={customer.key}>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedPhone(customer.phone);
                          setTab("activity");
                        }}
                        className={`flex w-full items-start gap-2.5 px-3 py-3 text-left transition-colors ${active ? "border-l-[3px] border-accent bg-accent-soft/30" : "border-l-[3px] border-transparent hover:bg-bg/70"}`}
                      >
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand/10 text-[11px] font-bold text-brand">
                          {customer.name.slice(0, 2).toUpperCase()}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-1.5">
                            <span className="truncate text-[12px] font-semibold text-fg">{customer.name || "Tanpa nama"}</span>
                            {customer.isMember ? <span className="rounded border border-brand/20 px-1 text-[8px] font-bold uppercase text-brand">Member</span> : null}
                          </span>
                          <span className="mt-0.5 block truncate text-[10px] text-muted">
                            {customer.phone}
                            {customer.profile?.nationality ? ` · ${customer.profile.nationality}` : ""}
                          </span>
                          <span className="mt-1 flex items-center gap-2 text-[9px] text-muted">
                            <span>{customer.reservationCount} reservasi</span>
                            <span>·</span>
                            <span className="tabular">{nominal(customer.totalPaid)}</span>
                          </span>
                        </span>
                        <span className="flex shrink-0 flex-col items-end gap-1">
                          {customer.nextVisit ? (
                            <span className="rounded bg-success-soft px-1.5 py-0.5 text-[8px] font-semibold text-success">Akan datang</span>
                          ) : customer.lastVisit ? (
                            <span className="text-[8px] text-muted">{relativeDate(customer.lastVisit)}</span>
                          ) : null}
                          <ChevronRight className="h-3.5 w-3.5 text-muted" />
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>

        <section className={`overflow-hidden rounded-md border border-line bg-surface ${selectedPhone ? "" : "hidden lg:block"}`}>
          {!selectedPhone ? (
            <EmptyState
              icon={UserRound}
              title="Pilih pelanggan"
              description="Pilih satu pelanggan di kiri untuk melihat riwayat kunjungan, treatment, pembayaran, dan catatan."
              className="min-h-[420px]"
            />
          ) : detailLoading && !detail ? (
            <div className="space-y-3 p-5">
              <div className="skeleton h-8 w-1/2 rounded" />
              <div className="skeleton h-24 rounded" />
              <div className="skeleton h-40 rounded" />
            </div>
          ) : detail ? (
            <div>
              <div className="border-b border-line px-4 py-4 sm:px-5">
                <button
                  type="button"
                  onClick={() => setSelectedPhone(null)}
                  className="mb-2 inline-flex items-center gap-1 text-[11px] font-semibold text-brand lg:hidden"
                >
                  <ArrowLeft className="h-3 w-3" /> Kembali ke daftar
                </button>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <span className="flex h-11 w-11 items-center justify-center rounded-full bg-brand text-sm font-bold text-white">
                      {detail.name.slice(0, 2).toUpperCase()}
                    </span>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-serif text-xl text-fg">{detail.name || "Tanpa nama"}</h2>
                        <Badge tone={detail.isMember ? "success" : "neutral"}>{detail.isMember ? "Member" : "Tamu"}</Badge>
                      </div>
                      <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
                        <span className="inline-flex items-center gap-1"><Phone className="h-3 w-3" />{detail.phone}</span>
                        {detail.email ? <span>{detail.email}</span> : null}
                        {detail.profile?.nationality ? <span>{detail.profile.nationality}</span> : null}
                      </p>
                    </div>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => setCreating(true)}>
                    <CalendarPlus className="h-3.5 w-3.5" /> Reservasi baru
                  </Button>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {[
                    ["Kunjungan", String(detail.stats.reservationCount)],
                    ["Selesai", String(detail.stats.completedCount)],
                    ["Total bayar", rupiah(detail.stats.totalPaid)],
                    ["Kunjungan berikutnya", detail.stats.nextVisit ? formatShortDateID(detail.stats.nextVisit) : "—"],
                  ].map(([label, value]) => (
                    <div key={label} className="rounded border border-line bg-bg/40 px-2.5 py-2">
                      <p className="text-[8px] font-semibold uppercase tracking-wider text-muted">{label}</p>
                      <p className="tabular mt-0.5 text-[13px] font-semibold text-fg">{value}</p>
                    </div>
                  ))}
                </div>

                <div className="mt-3 flex flex-wrap items-end gap-2">
                  <div className="w-full max-w-xs">
                    <Field label="Kewarganegaraan" htmlFor="customer-nationality">
                      <Select
                        id="customer-nationality"
                        value={nationality}
                        onChange={(e) => setNationality(e.target.value)}
                        disabled={!detail.isMember}
                      >
                        <option value="">Pilih negara</option>
                        {COUNTRY_NAMES.map((country) => (
                          <option key={country} value={country}>{country}</option>
                        ))}
                      </Select>
                    </Field>
                  </div>
                  {detail.isMember ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={saveNationality}
                      loading={savingNationality}
                      disabled={!nationality || nationality === detail.profile?.nationality}
                    >
                      Simpan
                    </Button>
                  ) : (
                    <p className="pb-2 text-[10px] text-muted">Tamu tanpa akun — kewarganegaraan belum tersedia.</p>
                  )}
                </div>
              </div>

              <div className="flex gap-1 border-b border-line px-3" role="tablist">
                {TABS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={tab === item.id}
                    onClick={() => setTab(item.id)}
                    className={[
                      "-mb-px border-b-2 px-3 py-2.5 text-[11px] font-semibold transition-colors",
                      tab === item.id ? "border-accent text-brand" : "border-transparent text-muted hover:text-fg",
                    ].join(" ")}
                  >
                    {item.label}
                    {item.id === "notes" ? <span className="ml-1 text-[9px] text-muted">{detail.notes.length}</span> : null}
                  </button>
                ))}
              </div>

              <div className="max-h-[calc(100vh-420px)] overflow-y-auto p-4 sm:p-5">
                {tab === "activity" ? (
                  detail.reservations.length === 0 ? (
                    <EmptyState icon={CalendarPlus} title="Belum ada reservasi" />
                  ) : (
                    <ol className="relative space-y-3 border-l border-line pl-4">
                      {detail.reservations.map((reservation) => (
                        <li key={reservation.id} className="relative">
                          <span className={`absolute -left-[21px] top-2 h-2 w-2 rounded-full ${reservation.status === "CANCELLED" || reservation.status === "REJECTED" ? "bg-danger" : reservation.status === "PENDING" ? "bg-warning" : "bg-success"}`} />
                          <button
                            type="button"
                            onClick={() => setReservationDetail(reservation)}
                            className="w-full rounded-md border border-line bg-surface px-3 py-2.5 text-left transition-colors hover:border-line-strong hover:bg-bg/40"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div>
                                <p className="text-[12px] font-semibold text-fg">{reservation.service.name}</p>
                                <p className="mt-0.5 text-[10px] text-muted">
                                  {formatShortDateID(reservation.date)} · {minutesToHHMM(reservation.startMinute)}–{minutesToHHMM(reservation.endMinute)} · {reservation.guests} tamu
                                </p>
                                <p className="mt-0.5 font-mono text-[9px] text-muted">{reservation.code}</p>
                              </div>
                              <div className="flex flex-col items-start gap-1">
                                <span className="text-[9px] font-semibold uppercase tracking-wider text-muted">Status Reservasi</span>
                                <StatusBadge status={reservation.status} />
                                <span className="mt-0.5 text-[9px] font-semibold uppercase tracking-wider text-muted">Status Pembayaran</span>
                                <PaymentBadge status={reservation.paymentStatus} />
                              </div>
                            </div>
                          </button>
                        </li>
                      ))}
                    </ol>
                  )
                ) : null}

                {tab === "payments" ? (
                  detail.payments.length === 0 ? (
                    <EmptyState icon={Wallet} title="Belum ada pembayaran" description="Pembayaran dicatat dari detail reservasi." />
                  ) : (
                    <ul className="divide-y divide-line rounded-md border border-line">
                      {detail.payments.map((payment) => (
                        <li key={payment.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
                          <div>
                            <p className="text-[12px] font-medium text-fg">{rupiah(payment.amount)} · {PAYMENT_METHOD[payment.method] ?? payment.method}</p>
                            <p className="text-[10px] text-muted">{payment.reservation.code} · {payment.reservation.service} · {formatShortDateID(payment.reservation.date)}</p>
                          </div>
                          <div className="text-right">
                            <p className="text-[10px] text-muted">{formatDateTimeID(payment.paidAt)} WITA</p>
                            <p className="text-[9px] font-semibold text-success">Sudah Dibayar</p>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )
                ) : null}

                {tab === "treatments" ? (
                  detail.treatments.length === 0 ? (
                    <EmptyState icon={Sparkles} title="Belum ada treatment" />
                  ) : (
                    <div className="overflow-hidden rounded-md border border-line">
                      <table className="w-full text-left text-[12px]">
                        <thead>
                          <tr className="border-b border-line bg-bg/50">
                            <th className="px-3 py-2 text-[9px] font-semibold uppercase tracking-wider text-muted">Treatment</th>
                            <th className="px-3 py-2 text-right text-[9px] font-semibold uppercase tracking-wider text-muted">Kunjungan</th>
                            <th className="px-3 py-2 text-right text-[9px] font-semibold uppercase tracking-wider text-muted">Terakhir</th>
                          </tr>
                        </thead>
                        <tbody>
                          {detail.treatments.map((treatment) => (
                            <tr key={treatment.name} className="border-b border-line/70 last:border-0">
                              <td className="px-3 py-2 font-medium text-fg">{treatment.name}</td>
                              <td className="px-3 py-2 text-right tabular">{treatment.count}</td>
                              <td className="px-3 py-2 text-right text-[10px] text-muted">{formatShortDateID(treatment.lastDate)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )
                ) : null}

                {tab === "notes" ? (
                  <div className="space-y-4">
                    <form onSubmit={addNote} className="rounded-md border border-line bg-bg/40 p-3">
                      <label htmlFor="customer-note" className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted">
                        <MessageSquarePlus className="h-3.5 w-3.5" /> Tambah catatan internal
                      </label>
                      <Textarea
                        id="customer-note"
                        value={noteBody}
                        onChange={(e) => setNoteBody(e.target.value)}
                        placeholder="Mis. preferensi tekanan, alergi, permintaan khusus, atau catatan kunjungan."
                        maxLength={500}
                        className="mt-1.5 min-h-16 bg-surface"
                      />
                      <div className="mt-2 flex justify-end">
                        <Button size="sm" type="submit" loading={savingNote}>Simpan catatan</Button>
                      </div>
                    </form>

                    {detail.notes.length === 0 ? (
                      <EmptyState icon={StickyNote} title="Belum ada catatan" description="Catatan internal membantu admin mengenali preferensi pelanggan." />
                    ) : (
                      <ul className="space-y-2">
                        {detail.notes.map((note) => (
                          <li key={note.id} className="rounded-md border border-line bg-surface px-3 py-2.5">
                            <p className="text-[12px] leading-relaxed text-fg">{note.body}</p>
                            <div className="mt-1.5 flex items-center justify-between gap-2">
                              <p className="text-[9px] text-muted">{note.authorName} · {formatDateTimeID(note.createdAt)} WITA</p>
                              <button
                                type="button"
                                onClick={() => deleteNote(note.id)}
                                className="inline-flex items-center gap-1 text-[9px] font-semibold text-danger hover:underline"
                              >
                                <Trash2 className="h-3 w-3" /> Hapus
                              </button>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ) : null}
              </div>
            </div>
          ) : (
            <ErrorState message="Detail pelanggan tidak dapat dimuat." onRetry={() => selectedPhone && loadDetail(selectedPhone)} />
          )}
        </section>
      </div>

      <ReservationDetailModal
        reservation={reservationDetail}
        open={!!reservationDetail}
        onClose={() => setReservationDetail(null)}
        onChanged={(updated) => {
          setReservationDetail(updated);
          if (selectedPhone) void loadDetail(selectedPhone);
          void load();
        }}
      />

      <CreateReservationModal
        open={creating}
        onClose={() => setCreating(false)}
        initialName={detail?.name ?? ""}
        initialPhone={detail?.phone ?? ""}
        onCreated={(reservation) => {
          setCreating(false);
          setReservationDetail(reservation);
          if (selectedPhone) void loadDetail(selectedPhone);
          void load();
        }}
      />
    </div>
  );
}
