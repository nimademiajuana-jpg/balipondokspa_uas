"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CircleDollarSign, CreditCard, ReceiptText, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState, PageHeader } from "@/components/ui/feedback";
import { PaymentBadge } from "@/components/ui/status-badge";
import { AdminCard, StatCard, TableShell, Td, Th } from "@/components/admin/ui";
import { ReservationDetailModal } from "@/components/admin/reservation-detail";
import { apiFetch, errorMessage } from "@/lib/api-client";
import { PAYMENT_METHOD } from "@/lib/status";
import type { Reservation } from "@/lib/types";
import { formatShortDateID, minutesToHHMM, nominal, rupiah } from "@/lib/utils";

type ListResponse = { reservations: Reservation[]; pagination: { total: number } };

export function PaymentsPage() {
  const [unpaid, setUnpaid] = useState<Reservation[]>([]);
  const [paid, setPaid] = useState<Reservation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Reservation | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [unpaidData, paidData] = await Promise.all([
        apiFetch<ListResponse>("/api/admin/reservations?paymentStatus=UNPAID&perPage=100"),
        apiFetch<ListResponse>("/api/admin/reservations?paymentStatus=PAID&perPage=100"),
      ]);
      setUnpaid(
        unpaidData.reservations.filter(
          (r) => !["PENDING", "REJECTED", "CANCELLED"].includes(r.status),
        ),
      );
      setPaid(paidData.reservations);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const totals = useMemo(() => {
    return {
      unpaid: unpaid.reduce((sum, r) => sum + r.totalAmount, 0),
      paid: paid.reduce((sum, r) => sum + (r.payment?.amount ?? r.totalAmount), 0),
      cash: paid.filter((r) => r.payment?.method === "CASH").reduce((sum, r) => sum + (r.payment?.amount ?? 0), 0),
      nonCash: paid.filter((r) => r.payment && r.payment.method !== "CASH").reduce((sum, r) => sum + (r.payment?.amount ?? 0), 0),
    };
  }, [unpaid, paid]);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Keuangan operasional"
        title="Status Pembayaran"
        description="Pembayaran dilakukan di lokasi. Pilih status Sudah Dibayar setelah pembayaran dicatat, atau Belum Dibayar bila belum dibayar."
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Belum Dibayar" value={unpaid.length} hint={rupiah(totals.unpaid)} icon={ReceiptText} tone="warning" />
        <StatCard label="Sudah Dibayar" value={paid.length} hint={rupiah(totals.paid)} icon={CircleDollarSign} tone="success" />
        <StatCard label="Tunai" value={rupiah(totals.cash)} hint="Pembayaran tunai tercatat" icon={Wallet} />
        <StatCard label="Kartu debit / kartu kredit" value={rupiah(totals.nonCash)} hint="Pembayaran non-tunai tercatat" icon={CreditCard} />
      </div>

      {error ? <ErrorState message={error} onRetry={load} /> : null}

      <AdminCard
        title={`Belum Dibayar (${unpaid.length})`}
        description="Reservasi aktif yang pembayarannya belum dicatat"
        bodyClassName="px-0 py-0 sm:px-0"
      >
        {loading ? (
          <div className="space-y-2 p-4">{Array.from({ length: 3 }).map((_, i) => <div key={i} className="skeleton h-12 rounded" />)}</div>
        ) : unpaid.length === 0 ? (
          <EmptyState icon={CircleDollarSign} title="Tidak ada tagihan terbuka" description="Semua reservasi aktif sudah dibayar." />
        ) : (
          <TableShell>
            <thead>
              <tr>
                <Th>Kode</Th>
                <Th>Pelanggan</Th>
                <Th>Layanan</Th>
                <Th>Jadwal</Th>
                <Th className="text-right">Total</Th>
                <Th className="text-right">Aksi</Th>
              </tr>
            </thead>
            <tbody>
              {unpaid.map((reservation) => (
                <tr key={reservation.id}>
                  <Td className="font-mono text-[11px]">{reservation.code}</Td>
                  <Td>
                    <p className="text-[12px] font-medium text-fg">{reservation.guestName}</p>
                    <p className="text-[11px] text-muted">{reservation.guestPhone}</p>
                  </Td>
                  <Td className="text-[12px]">{reservation.service.name}</Td>
                  <Td className="text-[12px] text-muted">{formatShortDateID(reservation.date)} · {minutesToHHMM(reservation.startMinute)}</Td>
                  <Td className="tabular text-right text-[12px] font-semibold">{nominal(reservation.totalAmount)}</Td>
                  <Td className="text-right">
                    <Button size="sm" onClick={() => setSelected(reservation)}>Catat bayar</Button>
                  </Td>
                </tr>
              ))}
            </tbody>
          </TableShell>
        )}
      </AdminCard>

      <AdminCard
        title={`Sudah Dibayar (${paid.length})`}
        description="Riwayat pembayaran yang sudah diterima"
        bodyClassName="px-0 py-0 sm:px-0"
        action={<Link href="/admin/laporan" className="text-[11px] font-semibold text-brand hover:underline">Lihat laporan</Link>}
      >
        {loading ? (
          <div className="space-y-2 p-4">{Array.from({ length: 3 }).map((_, i) => <div key={i} className="skeleton h-12 rounded" />)}</div>
        ) : paid.length === 0 ? (
          <EmptyState icon={CircleDollarSign} title="Belum ada pembayaran" description="Pembayaran yang dicatat admin akan muncul di sini." />
        ) : (
          <TableShell>
            <thead>
              <tr>
                <Th>Kode</Th>
                <Th>Pelanggan</Th>
                <Th>Metode</Th>
                <Th>Waktu bayar</Th>
                <Th>Pembayaran</Th>
                <Th className="text-right">Nominal</Th>
                <Th className="text-right">Aksi</Th>
              </tr>
            </thead>
            <tbody>
              {paid.map((reservation) => (
                <tr key={reservation.id}>
                  <Td className="font-mono text-[11px]">{reservation.code}</Td>
                  <Td>
                    <p className="text-[12px] font-medium text-fg">{reservation.guestName}</p>
                    <p className="text-[11px] text-muted">{reservation.service.name}</p>
                  </Td>
                  <Td className="text-[12px]">{reservation.payment ? (PAYMENT_METHOD[reservation.payment.method] ?? reservation.payment.method) : "—"}</Td>
                  <Td className="text-[12px] text-muted">{reservation.payment ? formatShortDateID(reservation.payment.paidAt.slice(0, 10)) : "—"}</Td>
                  <Td><PaymentBadge status={reservation.paymentStatus} /></Td>
                  <Td className="tabular text-right text-[12px] font-semibold">{nominal(reservation.payment?.amount ?? reservation.totalAmount)}</Td>
                  <Td className="text-right">
                    <Button size="sm" variant="secondary" onClick={() => setSelected(reservation)}>Detail</Button>
                  </Td>
                </tr>
              ))}
            </tbody>
          </TableShell>
        )}
      </AdminCard>

      <ReservationDetailModal
        reservation={selected}
        open={!!selected}
        onClose={() => setSelected(null)}
        onChanged={(updated) => {
          setSelected(updated);
          void load();
        }}
      />
    </div>
  );
}
