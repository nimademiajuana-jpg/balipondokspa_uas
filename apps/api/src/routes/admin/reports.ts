import { Router } from "express";
import { z } from "zod";
import PDFDocument from "pdfkit";
import { Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma.js";
import { asyncHandler } from "../../lib/http.js";
import { getSettings, BED_SPARE_MINUTES, BLOCKING_STATUSES } from "../../lib/reservation.js";
import { reservationInclude } from "../../lib/include.js";
import {
  addDays,
  isValidDate,
  monthRange,
  nowMinutesInZone,
  todayInZone,
  weekdayOf,
} from "../../lib/time.js";

export const adminReportsRouter = Router();

function dayBounds(date: string) {
  const start = new Date(`${date}T00:00:00+08:00`);
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
  return { start, end };
}

adminReportsRouter.get(
  "/dashboard",
  asyncHandler(async (_req, res) => {
    const today = todayInZone();
    const now = nowMinutesInZone();
    const month = today.slice(0, 7);
    const monthStart = new Date(`${month}-01T00:00:00+08:00`);
    const nextMonth = new Date(monthStart);
    nextMonth.setUTCMonth(nextMonth.getUTCMonth() + 1);
    const { start: todayStart, end: todayEnd } = dayBounds(today);
    const weekStart = addDays(today, -3);
    const weekEnd = addDays(today, 3);

    const [
      settings,
      todayReservations,
      pendingTotal,
      recent,
      beds,
      therapists,
      paymentsToday,
      paymentsMonth,
      estimateToday,
      estimateMonth,
      weekReservations,
      pendingReservations,
      pendingPayments,
      paymentPendingTotal,
      pendingPaymentValue,
    ] = await Promise.all([
      getSettings(),
      prisma.reservation.findMany({
        where: { date: today },
        include: {
          service: true,
          therapists: { include: { therapist: { select: { name: true } } } },
          bed: true,
        },
        orderBy: { startMinute: "asc" },
      }),
      prisma.reservation.count({ where: { status: "PENDING" } }),
      prisma.reservation.findMany({
        take: 8,
        orderBy: { createdAt: "desc" },
        include: {
          service: true,
          therapists: { include: { therapist: { select: { name: true } } } },
          bed: true,
        },
      }),
      prisma.bed.findMany({
        orderBy: { name: "asc" },
        include: {
          reservations: {
            where: {
              date: today,
              status: { in: [...BLOCKING_STATUSES] },
              startMinute: { lte: now },
              endMinute: { gt: now - BED_SPARE_MINUTES },
            },
            select: {
              id: true,
              code: true,
              guestName: true,
              startMinute: true,
              endMinute: true,
              service: { select: { name: true } },
            },
            take: 1,
          },
        },
      }),
      prisma.therapist.findMany({
        where: { isActive: true },
        orderBy: { name: "asc" },
        include: {
          schedules: { where: { dayOfWeek: weekdayOf(today) } },
          timeOffs: { where: { date: today } },
          assignments: {
            where: {
              reservation: {
                date: today,
                status: { in: ["PENDING", "CONFIRMED", "RESCHEDULED", "COMPLETED"] },
              },
            },
            include: {
              reservation: {
                select: {
                  id: true,
                  code: true,
                  guestName: true,
                  startMinute: true,
                  endMinute: true,
                  service: { select: { name: true } },
                },
              },
            },
          },
        },
      }),
      prisma.payment.aggregate({
        _sum: { amount: true },
        where: { paidAt: { gte: todayStart, lt: todayEnd } },
      }),
      prisma.payment.aggregate({
        _sum: { amount: true },
        where: { paidAt: { gte: monthStart, lt: nextMonth } },
      }),
      prisma.reservation.aggregate({
        _sum: { totalAmount: true },
        where: { date: today, status: { notIn: ["REJECTED", "CANCELLED"] } },
      }),
      prisma.reservation.aggregate({
        _sum: { totalAmount: true },
        where: {
          date: { gte: `${month}-01`, lte: `${month}-31` },
          status: { notIn: ["REJECTED", "CANCELLED"] },
        },
      }),
      prisma.reservation.findMany({
        where: { date: { gte: weekStart, lte: weekEnd }, status: { notIn: ["REJECTED", "CANCELLED"] } },
        select: { date: true, startMinute: true, status: true },
      }),
      prisma.reservation.findMany({
        where: { status: "PENDING" },
        orderBy: [{ date: "asc" }, { startMinute: "asc" }],
        take: 5,
        include: reservationInclude,
      }),
      prisma.reservation.findMany({
        where: {
          status: { in: ["CONFIRMED", "RESCHEDULED", "COMPLETED"] },
          paymentStatus: "UNPAID",
        },
        orderBy: [{ date: "asc" }, { startMinute: "asc" }],
        take: 5,
        include: reservationInclude,
      }),
      prisma.reservation.count({
        where: {
          status: { in: ["CONFIRMED", "RESCHEDULED", "COMPLETED"] },
          paymentStatus: "UNPAID",
        },
      }),
      prisma.reservation.aggregate({
        _sum: { totalAmount: true },
        where: {
          status: { in: ["CONFIRMED", "RESCHEDULED", "COMPLETED"] },
          paymentStatus: "UNPAID",
        },
      }),
    ]);

    const counts = {
      today: todayReservations.filter((r) => r.status !== "CANCELLED" && r.status !== "REJECTED").length,
      requestReceived: todayReservations.filter((r) => r.status === "PENDING").length,
      paymentPending: todayReservations.filter(
        (r) => ["CONFIRMED", "RESCHEDULED"].includes(r.status) && r.paymentStatus === "UNPAID",
      ).length,
      paid: todayReservations.filter(
        (r) => ["CONFIRMED", "RESCHEDULED"].includes(r.status) && r.paymentStatus === "PAID",
      ).length,
      serviceComplete: todayReservations.filter((r) => r.status === "COMPLETED").length,
      pendingTotal,
      paymentPendingTotal,
    };

    res.json({
      today,
      nowMinute: now,
      settings: {
        openMinute: settings.openMinute,
        closeMinute: settings.closeMinute,
        bufferMinutes: settings.bufferMinutes,
        demoMode: settings.demoMode,
      },
      counts,
      beds: beds.map((b) => ({
        id: b.id,
        name: b.name,
        area: b.area,
        current: b.reservations[0] ?? null,
      })),
      bedUsage: {
        used: beds.filter((b) => b.reservations.length > 0).length,
        total: beds.length,
        free: beds.filter((b) => b.reservations.length === 0).length,
      },
      therapists: therapists.map((t) => ({
        id: t.id,
        name: t.name,
        schedule: t.schedules[0]
          ? { startMinute: t.schedules[0].startMinute, endMinute: t.schedules[0].endMinute }
          : null,
        timeOff: t.timeOffs[0]?.reason ?? null,
        assignments: t.assignments
          .map((a) => a.reservation)
          .sort((a, b) => a.startMinute - b.startMinute),
      })),
      payments: {
        today: paymentsToday._sum.amount ?? 0,
        month: paymentsMonth._sum.amount ?? 0,
        estimateToday: estimateToday._sum.totalAmount ?? 0,
        estimateMonth: estimateMonth._sum.totalAmount ?? 0,
      },
      week: Array.from({ length: 7 }, (_, index) => {
        const date = addDays(weekStart, index);
        const dayReservations = weekReservations.filter((r) => r.date === date);
        return {
          date,
          count: dayReservations.length,
          completed: dayReservations.filter((r) => r.status === "COMPLETED").length,
          pending: dayReservations.filter((r) => r.status === "PENDING").length,
        };
      }),
      todayReservations,
      recentReservations: recent,
      actionRequired: {
        pendingReservations,
        pendingPayments,
        paymentPendingTotal,
        paymentPendingValue: pendingPaymentValue._sum.totalAmount ?? 0,
      },
    });
  }),
);

// Laporan booking bulanan: seluruh record reservasi pada bulan/tahun terpilih,
// dihitung langsung dari database sehingga selalu ikut berubah saat ada reservasi baru.
adminReportsRouter.get(
  "/reports/bookings",
  asyncHandler(async (req, res) => {
    const today = todayInZone();
    const q = z
      .object({
        month: z
          .string()
          .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Format bulan harus YYYY-MM.")
          .default(today.slice(0, 7)),
      })
      .parse(req.query);

    const { from, to } = monthRange(`${q.month}-01`);

    const reservations = await prisma.reservation.findMany({
      where: { date: { gte: from, lte: to } },
      include: {
        service: { select: { name: true, durationMinutes: true, category: true } },
        bed: { select: { name: true, area: true } },
      },
      orderBy: [{ date: "asc" }, { startMinute: "asc" }],
    });

    const paid = reservations.filter((r) => r.paymentStatus === "PAID");
    const unpaid = reservations.filter((r) => r.paymentStatus === "UNPAID");
    const cancelled = reservations.filter((r) => ["CANCELLED", "REJECTED"].includes(r.status));

    res.json({
      month: q.month,
      range: { from, to },
      summary: {
        totalBookings: reservations.length,
        activeBookings: reservations.length - cancelled.length,
        cancelledBookings: cancelled.length,
        paidCount: paid.length,
        unpaidCount: unpaid.length,
        paidValue: paid.reduce((sum, r) => sum + r.totalAmount, 0),
        unpaidValue: unpaid.reduce((sum, r) => sum + r.totalAmount, 0),
      },
      bookings: reservations.map((r) => ({
        id: r.id,
        code: r.code,
        guestName: r.guestName,
        nationality: r.nationality,
        serviceName: r.service.name,
        durationMinutes: r.service.durationMinutes,
        date: r.date,
        startMinute: r.startMinute,
        endMinute: r.endMinute,
        bedName: r.bed?.name ?? null,
        status: r.status,
        paymentStatus: r.paymentStatus,
        totalAmount: r.totalAmount,
      })),
    });
  }),
);

// ---------------------------------------------------------------
// Laporan transaksi dengan filter yang dapat dikombinasikan.
// Filter: harian (date), bulanan (month), rentang tanggal (from/to),
// status pembayaran, dan status reservasi. Semua dihitung dari database.
// ---------------------------------------------------------------

const reportsQuerySchema = z.object({
  date: z.string().trim().optional(),
  month: z.string().trim().optional(),
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),
  paymentStatus: z.string().trim().default("ALL"),
  status: z.string().trim().default("ALL"),
  scope: z.enum(["filtered", "all"]).default("filtered"),
});

type ReportsQuery = z.infer<typeof reportsQuerySchema>;

function monthEnd(month: string) {
  const [y, m] = month.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${month}-${String(last).padStart(2, "0")}`;
}

export function resolveReportRange(q: Pick<ReportsQuery, "date" | "month" | "from" | "to">) {
  const today = todayInZone();
  let from = q.from && isValidDate(q.from) ? q.from : `${today.slice(0, 7)}-01`;
  let to = q.to && isValidDate(q.to) ? q.to : today;

  if (q.month && /^\d{4}-(0[1-9]|1[0-2])$/.test(q.month)) {
    const start = `${q.month}-01`;
    const end = monthEnd(q.month);
    from = q.from && isValidDate(q.from) && q.from > start ? q.from : start;
    to = q.to && isValidDate(q.to) && q.to < end ? q.to : end;
  }
  if (q.date && isValidDate(q.date)) {
    from = q.date;
    to = q.date;
  }
  if (from > to) from = to;
  return { from, to };
}

function reportWhere(q: ReportsQuery, from: string, to: string) {
  const where: Prisma.ReservationWhereInput = {};
  if (q.scope === "all") return where;

  where.date = { gte: from, lte: to };
  if (q.paymentStatus === "PAID" || q.paymentStatus === "UNPAID") {
    where.paymentStatus = q.paymentStatus;
  }

  const map: Record<string, Prisma.ReservationWhereInput> = {
    REQUEST_RECEIVED: { status: "PENDING" },
    PAYMENT_PENDING: { status: { in: ["CONFIRMED", "RESCHEDULED"] }, paymentStatus: "UNPAID" },
    PAID: { status: { in: ["CONFIRMED", "RESCHEDULED"] }, paymentStatus: "PAID" },
    SERVICE_COMPLETE: { status: "COMPLETED" },
    REJECTED: { status: "REJECTED" },
    CANCELLED: { status: "CANCELLED" },
  };
  const raw = ["PENDING", "CONFIRMED", "RESCHEDULED", "COMPLETED", "REJECTED", "CANCELLED"];
  if (map[q.status]) Object.assign(where, map[q.status]);
  else if (raw.includes(q.status)) where.status = q.status;

  return where;
}

const reportInclude = {
  service: { select: { id: true, name: true, category: true, durationMinutes: true } },
  payment: true,
  therapists: { include: { therapist: { select: { name: true } } } },
} satisfies Prisma.ReservationInclude;

adminReportsRouter.get(
  "/reports",
  asyncHandler(async (req, res) => {
    const q = reportsQuerySchema.parse(req.query);
    const { from, to } = resolveReportRange(q);
    if (from > to) {
      res.status(400).json({ error: "Tanggal awal harus sebelum tanggal akhir.", code: "INVALID_RANGE" });
      return;
    }

    const reservations = await prisma.reservation.findMany({
      where: reportWhere(q, from, to),
      include: reportInclude,
      orderBy: [{ date: "asc" }, { startMinute: "asc" }],
    });

    const bookings = reservations.map((r) => ({
      id: r.id,
      code: r.code,
      date: r.date,
      startMinute: r.startMinute,
      endMinute: r.endMinute,
      guestName: r.guestName,
      guests: r.guests,
      serviceName: r.service.name,
      serviceCategory: r.service.category,
      durationMinutes: r.service.durationMinutes,
      totalAmount: r.totalAmount,
      paidAmount: r.payment?.amount ?? 0,
      method: r.payment?.method ?? null,
      paidAt: r.payment?.paidAt ?? null,
      therapists: r.therapists.map((row) => row.therapist.name).join(", "),
      therapistCount: r.therapists.length,
      status: r.status,
      paymentStatus: r.paymentStatus,
    }));

    const active = reservations.filter((r) => !["REJECTED", "CANCELLED"].includes(r.status));
    const byStatus: Record<string, number> = {};
    const byService = new Map<string, { name: string; category: string; count: number; value: number }>();
    const byNationality = new Map<string, number>();
    let estimatedValue = 0;
    let totalBilled = 0;
    let receivedValue = 0;
    for (const r of reservations) {
      byStatus[r.status] = (byStatus[r.status] ?? 0) + 1;
      totalBilled += r.totalAmount;
      receivedValue += r.payment?.amount ?? 0;
      if (["REJECTED", "CANCELLED"].includes(r.status)) continue;
      const nationality = r.nationality?.trim();
      if (nationality) byNationality.set(nationality, (byNationality.get(nationality) ?? 0) + 1);
      const entry = byService.get(r.service.id) ?? {
        name: r.service.name,
        category: r.service.category,
        count: 0,
        value: 0,
      };
      entry.count += 1;
      entry.value += r.totalAmount;
      estimatedValue += r.totalAmount;
      byService.set(r.service.id, entry);
    }

    // Full daily series for the selected range.
    const daily: { date: string; reservations: number; revenue: number }[] = [];
    let cursor = from;
    let guard = 0;
    while (cursor <= to && guard < 800) {
      daily.push({ date: cursor, reservations: 0, revenue: 0 });
      cursor = addDays(cursor, 1);
      guard += 1;
    }
    const dailyIndex = new Map(daily.map((d, i) => [d.date, i]));
    for (const r of reservations) {
      const idx = dailyIndex.get(r.date);
      if (idx !== undefined) daily[idx].reservations += 1;
    }
    for (const r of reservations) {
      if (!r.payment) continue;
      const dateStr = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Makassar",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(r.payment.paidAt);
      const idx = dailyIndex.get(dateStr);
      if (idx !== undefined) daily[idx].revenue += r.payment.amount;
    }

    const unpaid = active.filter(
      (r) => ["CONFIRMED", "RESCHEDULED", "COMPLETED"].includes(r.status) && r.paymentStatus === "UNPAID",
    );
    const receivableValue = unpaid.reduce((sum, r) => sum + r.totalAmount, 0);
    const byWorkflow = {
      REQUEST_RECEIVED: reservations.filter((r) => r.status === "PENDING").length,
      PAYMENT_PENDING: reservations.filter(
        (r) => ["CONFIRMED", "RESCHEDULED"].includes(r.status) && r.paymentStatus === "UNPAID",
      ).length,
      PAID: reservations.filter(
        (r) => ["CONFIRMED", "RESCHEDULED"].includes(r.status) && r.paymentStatus === "PAID",
      ).length,
      SERVICE_COMPLETE: reservations.filter((r) => r.status === "COMPLETED").length,
      REJECTED: reservations.filter((r) => r.status === "REJECTED").length,
      CANCELLED: reservations.filter((r) => r.status === "CANCELLED").length,
    };

    res.json({
      range: { from, to },
      filters: {
        date: q.date ?? "",
        month: q.month ?? "",
        from: q.from ?? "",
        to: q.to ?? "",
        paymentStatus: q.paymentStatus,
        status: q.status,
      },
      summary: {
        totalReservations: reservations.length,
        activeReservations: active.length,
        completed: byStatus.COMPLETED ?? 0,
        cancelled: reservations.filter((r) => ["CANCELLED", "REJECTED"].includes(r.status)).length,
        estimatedValue,
        receivedValue,
        receivableValue,
        unpaidCount: unpaid.length,
        totalBilled,
        totalGuests: reservations.reduce((sum, r) => sum + r.guests, 0),
      },
      byStatus,
      byWorkflow,
      topServices: [...byService.values()].sort((a, b) => b.count - a.count).slice(0, 8),
      nationalities: [...byNationality.entries()]
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
        .slice(0, 8),
      daily,
      bookings,
      transactions: reservations
        .filter((r) => r.payment)
        .map((r) => ({
          id: r.payment!.id,
          amount: r.payment!.amount,
          method: r.payment!.method,
          paidAt: r.payment!.paidAt,
          recordedBy: "",
          reservation: {
            code: r.code,
            guestName: r.guestName,
            date: r.date,
            service: { name: r.service.name },
          },
        }))
        .sort((a, b) => (a.paidAt < b.paidAt ? 1 : -1)),
      settings: {
        cancellationCutoffHours: (await getSettings()).cancellationCutoffHours,
        demoMode: (await getSettings()).demoMode,
      },
    });
  }),
);

// ---------------------------------------------------------------
// Export PDF — data asli dari database, layout landscape A4 dengan
// pergantian halaman otomatis dan ringkasan di bagian bawah.
// ---------------------------------------------------------------

// Label status reservasi & pembayaran untuk laporan PDF.
const PDF_STATUS: Record<string, string> = {
  PENDING: "Menunggu Konfirmasi",
  CONFIRMED: "Dikonfirmasi",
  RESCHEDULED: "Dijadwalkan Ulang",
  COMPLETED: "Layanan Selesai",
  REJECTED: "Ditolak",
  CANCELLED: "Dibatalkan",
  // Alias status lama tetap dipetakan ke status reservasi yang setara.
  REQUEST_RECEIVED: "Menunggu Konfirmasi",
  PAYMENT_PENDING: "Dikonfirmasi",
  PAID: "Dikonfirmasi",
  SERVICE_COMPLETE: "Layanan Selesai",
};

const PDF_PAYMENT: Record<string, string> = {
  PAID: "Sudah Dibayar",
  UNPAID: "Belum Dibayar",
};

const PDF_METHOD: Record<string, string> = {
  CASH: "Tunai",
  DEBIT: "Kartu Debit",
  CREDIT: "Kartu Kredit",
};

function formatPdfDate(date: string) {
  const [y, m, d] = date.split("-");
  return `${d}/${m}/${y}`;
}

function formatPdfDateTime(value: Date | string) {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Makassar",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function money(value: number) {
  return Number(value ?? 0).toLocaleString("id-ID");
}

adminReportsRouter.get(
  "/reports/export.pdf",
  asyncHandler(async (req, res) => {
    const q = reportsQuerySchema.parse(req.query);
    const { from, to } = resolveReportRange(q);
    const ignoreFilters = q.scope === "all";

    const reservations = await prisma.reservation.findMany({
      where: ignoreFilters ? {} : reportWhere(q, from, to),
      include: reportInclude,
      orderBy: [{ date: "asc" }, { startMinute: "asc" }],
    });

    const settings = await getSettings();
    const rows = reservations.map((r) => ({
      code: r.code,
      date: r.date,
      guestName: r.guestName,
      serviceName: r.service.name,
      guests: r.guests,
      totalAmount: r.totalAmount,
      paidAmount: r.payment?.amount ?? 0,
      method: r.payment ? PDF_METHOD[r.payment.method] ?? r.payment.method : "-",
      therapists: r.therapists.map((row) => row.therapist.name).join(", ") || "-",
      status: PDF_STATUS[r.status] ?? r.status,
      paymentStatus: PDF_PAYMENT[r.paymentStatus] ?? r.paymentStatus,
    }));

    const totalBilled = rows.reduce((sum, row) => sum + row.totalAmount, 0);
    const totalPaid = rows.reduce((sum, row) => sum + row.paidAmount, 0);

    const doc = new PDFDocument({
      size: "A4",
      layout: "landscape",
      margins: { top: 34, bottom: 34, left: 28, right: 28 },
      bufferPages: true,
      info: {
        Title: "Laporan Pembayaran & Pesanan - Bali Pondok Spa Ubud",
        Author: settings.spaName,
        Subject: "Laporan operasional reservasi dan pembayaran",
      },
    });

    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    const finished = new Promise<Buffer>((resolve) => {
      doc.on("end", () => resolve(Buffer.concat(chunks)));
    });

    const pageWidth = doc.page.width;
    const pageHeight = doc.page.height;
    const left = doc.page.margins.left;
    const usableWidth = pageWidth - left - doc.page.margins.right;
    const bottomLimit = pageHeight - doc.page.margins.bottom - 22;

    const columns = [
      { key: "no", label: "No", width: 22, align: "center" as const },
      { key: "code", label: "Kode Reservasi", width: 82, align: "left" as const },
      { key: "date", label: "Tanggal Layanan", width: 58, align: "left" as const },
      { key: "guestName", label: "Nama Pelanggan", width: 84, align: "left" as const },
      { key: "serviceName", label: "Layanan / Paket", width: 96, align: "left" as const },
      { key: "guests", label: "Jumlah Tamu", width: 36, align: "center" as const },
      { key: "totalAmount", label: "Total Tagihan", width: 64, align: "right" as const },
      { key: "paidAmount", label: "Jumlah Dibayar", width: 64, align: "right" as const },
      { key: "method", label: "Metode Bayar", width: 48, align: "left" as const },
      { key: "therapists", label: "Nama Terapis", width: 82, align: "left" as const },
      { key: "status", label: "Status Reservasi", width: 78, align: "left" as const },
      { key: "paymentStatus", label: "Status Pembayaran", width: 66, align: "left" as const },
    ];

    const totalColumnWidth = columns.reduce((sum, column) => sum + column.width, 0);
    // Pastikan total lebar kolom tidak pernah melebihi area cetak.
    const scale = Math.min(1, usableWidth / totalColumnWidth);
    const widths = columns.map((column) => Math.floor(column.width * scale));
    const tableWidth = widths.reduce((sum, width) => sum + width, 0);
    const innerWidths = widths.map((width) => width - 6);

    function drawTableHeaderRow(y: number) {
      const headerHeight = 24;
      doc.rect(left, y, tableWidth, headerHeight).fill("#6B4226");
      let x = left;
      columns.forEach((column, index) => {
        doc
          .fillColor("#FFFFFF")
          .font("Helvetica-Bold")
          .fontSize(6.8)
          .text(column.label, x + 3, y + 7, {
            width: innerWidths[index],
            align: column.align,
            lineBreak: false,
          });
        x += widths[index];
      });
      doc
        .moveTo(left, y + headerHeight)
        .lineTo(left + tableWidth, y + headerHeight)
        .lineWidth(0.6)
        .strokeColor("#6B4226")
        .stroke();
      return y + headerHeight + 2;
    }

    function drawReportHeader() {
      let y = doc.page.margins.top;
      doc
        .fillColor("#2B1D14")
        .font("Helvetica-Bold")
        .fontSize(15)
        .text("LAPORAN PEMBAYARAN & PESANAN", left, y, {
          width: usableWidth,
          align: "center",
        });
      y += 20;
      doc
        .fillColor("#6B4226")
        .font("Helvetica-Bold")
        .fontSize(9)
        .text(`${settings.spaName}`, left, y, { width: usableWidth, align: "center" });
      y += 12;
      doc
        .fillColor("#5B4A3F")
        .font("Helvetica")
        .fontSize(7.5)
        .text(settings.address, left, y, { width: usableWidth, align: "center" });
      y += 12;

      const periodLabel = ignoreFilters
        ? "Seluruh data reservasi (tanpa filter)"
        : q.date
          ? `Tanggal layanan: ${formatPdfDate(from)}`
          : q.month && !q.from && !q.to
            ? `Bulan: ${q.month} (${formatPdfDate(from)} — ${formatPdfDate(to)})`
            : `Periode: ${formatPdfDate(from)} — ${formatPdfDate(to)}`;
      const filterBits: string[] = [];
      if (!ignoreFilters) {
        if (q.paymentStatus !== "ALL") {
          filterBits.push(`Status Pembayaran: ${PDF_PAYMENT[q.paymentStatus] ?? q.paymentStatus}`);
        }
        if (q.status !== "ALL") {
          filterBits.push(`Status Reservasi: ${PDF_STATUS[q.status] ?? q.status}`);
        }
      }
      doc
        .fillColor("#2B1D14")
        .font("Helvetica")
        .fontSize(8)
        .text(
          [periodLabel, ...(filterBits.length ? filterBits : ["Semua status reservasi & pembayaran"])].join("  ·  "),
          left,
          y,
          { width: usableWidth, align: "center" },
        );
      y = doc.y + 3;
      doc
        .fillColor("#5B4A3F")
        .font("Helvetica")
        .fontSize(7.5)
        .text(`Dicetak: ${formatPdfDateTime(new Date())} WITA  ·  Jumlah data: ${rows.length} reservasi`, left, y, {
          width: usableWidth,
          align: "center",
        });
      y = doc.y + 6;
      doc
        .moveTo(left, y)
        .lineTo(left + usableWidth, y)
        .lineWidth(1)
        .strokeColor("#C9B79C")
        .stroke();
      y += 8;
      return y;
    }

    function drawDocumentHeader() {
      return drawTableHeaderRow(drawReportHeader()) + 2;
    }

    let y = drawDocumentHeader();

    if (rows.length === 0) {
      doc
        .fillColor("#5B4A3F")
        .font("Helvetica-Oblique")
        .fontSize(10)
        .text("Tidak ada reservasi pada filter yang dipilih.", left, y + 20, {
          width: tableWidth,
          align: "center",
        });
      y += 44;
    }

    const bodyFontSize = 7.4;
    rows.forEach((row, index) => {
      const values: Record<string, string> = {
        no: String(index + 1),
        code: row.code,
        date: formatPdfDate(row.date),
        guestName: row.guestName,
        serviceName: row.serviceName,
        guests: String(row.guests),
        totalAmount: `Rp ${money(row.totalAmount)}`,
        paidAmount: `Rp ${money(row.paidAmount)}`,
        method: row.method,
        therapists: row.therapists,
        status: row.status,
        paymentStatus: row.paymentStatus,
      };

      // Hitung tinggi baris dari sel yang paling banyak membungkus teks.
      let contentHeight = 0;
      columns.forEach((column, columnIndex) => {
        doc.font("Helvetica").fontSize(bodyFontSize);
        const height = doc.heightOfString(values[column.key] ?? "", {
          width: innerWidths[columnIndex],
          align: column.align,
          lineGap: 1,
        });
        if (height > contentHeight) contentHeight = height;
      });
      const rowHeight = Math.max(16, Math.ceil(contentHeight) + 8);

      if (y + rowHeight > bottomLimit) {
        doc.addPage();
        y = drawDocumentHeader();
      }

      if (index % 2 === 0) {
        doc.rect(left, y, tableWidth, rowHeight).fill("#F8F3EC");
      }
      let x = left;
      columns.forEach((column, columnIndex) => {
        doc
          .fillColor("#2B1D14")
          .font("Helvetica")
          .fontSize(bodyFontSize)
          .text(values[column.key] ?? "", x + 3, y + 4, {
            width: innerWidths[columnIndex],
            align: column.align,
            lineGap: 1,
          });
        x += widths[columnIndex];
      });
      doc
        .moveTo(left, y + rowHeight)
        .lineTo(left + tableWidth, y + rowHeight)
        .lineWidth(0.4)
        .strokeColor("#E3D6C3")
        .stroke();
      y += rowHeight;
    });

    // Ringkasan di bagian bawah; pindah halaman bila ruang tidak cukup.
    if (y + 78 > bottomLimit) {
      doc.addPage();
      y = drawReportHeader();
      y += 12;
      doc
        .fillColor("#2B1D14")
        .font("Helvetica-Bold")
        .fontSize(9)
        .text("Ringkasan Laporan", left, y, { width: tableWidth });
      y += 16;
    } else {
      y += 12;
      doc
        .moveTo(left, y)
        .lineTo(left + tableWidth, y)
        .lineWidth(1)
        .strokeColor("#C9B79C")
        .stroke();
      y += 8;
    }

    const summaryWidth = Math.min(300, tableWidth * 0.5);
    const summaryX = left + tableWidth - summaryWidth;
    const summaryRows: [string, number][] = [
      ["Jumlah reservasi", rows.length],
      ["Total tagihan", totalBilled],
      ["Total pembayaran diterima", totalPaid],
    ];
    summaryRows.forEach(([label, value], summaryIndex) => {
      const isLast = summaryIndex === summaryRows.length - 1;
      const isMoney = label !== "Jumlah reservasi";
      doc
        .fillColor(isLast ? "#6B4226" : "#5B4A3F")
        .font(isLast ? "Helvetica-Bold" : "Helvetica")
        .fontSize(isLast ? 9 : 8.5)
        .text(label, summaryX, y, { width: 170, align: "left", lineBreak: false });
      doc
        .fillColor("#2B1D14")
        .font("Helvetica-Bold")
        .fontSize(isLast ? 9.5 : 8.5)
        .text(isMoney ? `Rp ${money(value)}` : String(value), summaryX + 170, y, {
          width: summaryWidth - 170,
          align: "right",
          lineBreak: false,
        });
      y += 15;
    });
    doc
      .fillColor("#7A6A5E")
      .font("Helvetica-Oblique")
      .fontSize(7)
      .text(
        "Seluruh nominal dalam Rupiah. Total tagihan menjumlahkan semua reservasi pada hasil filter; total pembayaran diterima hanya menjumlahkan pembayaran yang sudah dicatat.",
        left,
        y - 30,
        { width: Math.max(160, tableWidth - summaryWidth - 12) },
      );

    const range = doc.bufferedPageRange();
    const footerY = pageHeight - doc.page.margins.bottom - 16;
    for (let pageIndex = 0; pageIndex < range.count; pageIndex += 1) {
      doc.switchToPage(range.start + pageIndex);
      doc
        .fillColor("#8A7A6C")
        .font("Helvetica")
        .fontSize(7)
        .text("Bali Pondok Spa Ubud — Laporan Pembayaran & Pesanan", left, footerY, {
          width: tableWidth,
          align: "left",
          lineBreak: false,
        })
        .text(
          `Halaman ${pageIndex + 1} dari ${range.count}`,
          left,
          footerY,
          { width: tableWidth, align: "right", lineBreak: false },
        );
    }

    doc.end();
    const buffer = await finished;

    const filename = ignoreFilters
      ? `laporan-pembayaran-semua-data.pdf`
      : `laporan-pembayaran-${from}-${to}.pdf`;
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.setHeader("Content-Length", String(buffer.length));
    res.end(buffer);
  }),
);
