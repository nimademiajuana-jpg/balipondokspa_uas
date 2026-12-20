import * as React from "react";
import { AlertCircle, Ban, CalendarClock, CheckCircle2, Clock, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { PAYMENT_STATUS, reservationStatus, statusToneClass } from "@/lib/status";
import { t } from "@/lib/i18n";

export function Badge({
  children,
  className,
  tone = "neutral",
}: {
  children: React.ReactNode;
  className?: string;
  tone?: "neutral" | "success" | "warning" | "danger" | "info";
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-none",
        statusToneClass(tone),
        className,
      )}
    >
      {children}
    </span>
  );
}

function StatusIcon({ status }: { status: string }) {
  if (status === "COMPLETED") return <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />;
  if (status === "REJECTED") return <XCircle className="h-3.5 w-3.5" aria-hidden />;
  if (status === "CANCELLED") return <Ban className="h-3.5 w-3.5" aria-hidden />;
  if (status === "PENDING") return <AlertCircle className="h-3.5 w-3.5" aria-hidden />;
  if (status === "RESCHEDULED") return <CalendarClock className="h-3.5 w-3.5" aria-hidden />;
  if (status === "CONFIRMED") return <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />;
  return <Clock className="h-3.5 w-3.5" aria-hidden />;
}

// Status reservasi saja — tidak pernah menampilkan status pembayaran.
// Gunakan PaymentBadge untuk status pembayaran.
export function StatusBadge({
  status,
  className,
}: {
  status: string;
  paymentStatus?: string;
  className?: string;
}) {
  const meta = reservationStatus(status);
  return (
    <Badge tone={meta.tone} className={className}>
      <StatusIcon status={status} />
      {t(meta.label)}
    </Badge>
  );
}

export function PaymentBadge({ status }: { status: string }) {
  const meta = PAYMENT_STATUS[status] ?? PAYMENT_STATUS.UNPAID;
  return (
    <Badge tone={meta.tone}>
      {status === "PAID" ? <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> : <Clock className="h-3.5 w-3.5" aria-hidden />}
      {t(meta.label)}
    </Badge>
  );
}

export function BookingStatusBadge({
  status,
  paymentStatus,
}: {
  status: string;
  paymentStatus?: string;
}) {
  return <StatusBadge status={status} paymentStatus={paymentStatus} />;
}

export function CustomerStatusBadge({
  status,
  className,
}: {
  status: string;
  paymentStatus?: string;
  className?: string;
}) {
  return <StatusBadge status={status} className={className} />;
}

export function RescheduleBadge() {
  return (
    <Badge tone="info">
      <CalendarClock className="h-3.5 w-3.5" aria-hidden />
      {t("Dijadwalkan Ulang")}
    </Badge>
  );
}
