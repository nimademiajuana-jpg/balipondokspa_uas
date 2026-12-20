import { Router } from "express";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma.js";
import { ApiError, asyncHandler } from "../../lib/http.js";
import { reservationInclude } from "../../lib/include.js";
import {
  checkSlot,
  generateReservationCode,
  getAvailability,
  getSettings,
  BLOCKING_STATUSES,
  BED_SPARE_MINUTES,
} from "../../lib/reservation.js";
import { isValidDate, minutesToHHMM, todayInZone, overlaps } from "../../lib/time.js";
import { normalizePhone } from "../../lib/phone.js";
import { notifyReservation } from "../../lib/notifications.js";
import { sendBookingConfirmationEmail } from "../../lib/email.js";
import { withKeyLock } from "../../lib/lock.js";

export const adminReservationsRouter = Router();

const listQuery = z.object({
  search: z.string().trim().optional(),
  status: z.string().trim().optional(),
  workflow: z.string().trim().optional(),
  paymentStatus: z.string().trim().optional(),
  date: z.string().trim().optional(),
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).default(1),
  perPage: z.coerce.number().int().min(1).max(100).default(20),
});

adminReservationsRouter.get(
  "/reservations",
  asyncHandler(async (req, res) => {
    const q = listQuery.parse(req.query);
    const where: Prisma.ReservationWhereInput = {};
    if (q.search) {
      where.OR = [
        { guestName: { contains: q.search, mode: "insensitive" } },
        { guestPhone: { contains: q.search } },
        { code: { contains: q.search, mode: "insensitive" } },
      ];
    }
    if (q.status && q.status !== "ALL") where.status = q.status;
    if (q.workflow && q.workflow !== "ALL") {
      if (q.workflow === "REQUEST_RECEIVED") where.status = "PENDING";
      if (q.workflow === "PAYMENT_PENDING") {
        where.status = { in: ["CONFIRMED", "RESCHEDULED"] };
        where.paymentStatus = "UNPAID";
      }
      if (q.workflow === "PAID") {
        where.status = { in: ["CONFIRMED", "RESCHEDULED"] };
        where.paymentStatus = "PAID";
      }
      if (q.workflow === "SERVICE_COMPLETE") where.status = "COMPLETED";
      if (q.workflow === "REJECTED") where.status = "REJECTED";
      if (q.workflow === "CANCELLED") where.status = "CANCELLED";
    }
    if (q.paymentStatus && q.paymentStatus !== "ALL") where.paymentStatus = q.paymentStatus;
    if (q.date) where.date = q.date;
    if (q.from || q.to) {
      where.date = {
        ...(q.from ? { gte: q.from } : {}),
        ...(q.to ? { lte: q.to } : {}),
      };
    }

    const [items, total, statusCounts, requestReceived, paymentPending, paid, serviceComplete, rejected, cancelled] =
      await Promise.all([
        prisma.reservation.findMany({
          where,
          include: reservationInclude,
          orderBy: [{ date: "desc" }, { startMinute: "desc" }],
          skip: (q.page - 1) * q.perPage,
          take: q.perPage,
        }),
        prisma.reservation.count({ where }),
        prisma.reservation.groupBy({
          by: ["status"],
          _count: { _all: true },
          where: { date: q.date || undefined },
        }),
        prisma.reservation.count({ where: { date: q.date || undefined, status: "PENDING" } }),
        prisma.reservation.count({
          where: {
            date: q.date || undefined,
            status: { in: ["CONFIRMED", "RESCHEDULED"] },
            paymentStatus: "UNPAID",
          },
        }),
        prisma.reservation.count({
          where: {
            date: q.date || undefined,
            status: { in: ["CONFIRMED", "RESCHEDULED"] },
            paymentStatus: "PAID",
          },
        }),
        prisma.reservation.count({ where: { date: q.date || undefined, status: "COMPLETED" } }),
        prisma.reservation.count({ where: { date: q.date || undefined, status: "REJECTED" } }),
        prisma.reservation.count({ where: { date: q.date || undefined, status: "CANCELLED" } }),
      ]);

    res.json({
      reservations: items,
      pagination: { page: q.page, perPage: q.perPage, total, pages: Math.ceil(total / q.perPage) },
      counts: Object.fromEntries(statusCounts.map((c) => [c.status, c._count._all])),
      workflowCounts: {
        REQUEST_RECEIVED: requestReceived,
        PAYMENT_PENDING: paymentPending,
        PAID: paid,
        SERVICE_COMPLETE: serviceComplete,
        REJECTED: rejected,
        CANCELLED: cancelled,
      },
    });
  }),
);

adminReservationsRouter.get(
  "/reservations/:id",
  asyncHandler(async (req, res) => {
    const reservation = await prisma.reservation.findUnique({
      where: { id: String(req.params.id) },
      include: reservationInclude,
    });
    if (!reservation) throw new ApiError(404, "Reservasi tidak ditemukan.", "NOT_FOUND");
    res.json({ reservation });
  }),
);

adminReservationsRouter.get(
  "/availability",
  asyncHandler(async (req, res) => {
    const q = z
      .object({
        date: z.string().refine(isValidDate),
        startMinute: z.coerce.number().int().min(0).max(1439),
        endMinute: z.coerce.number().int().min(1).max(1440),
        excludeReservationId: z.string().optional(),
      })
      .parse(req.query);
    const availability = await getAvailability(q);
    res.json(availability);
  }),
);

const createSchema = z.object({
  name: z.string().trim().min(2).max(80),
  phone: z.string().trim().min(8).max(24),
  email: z.string().trim().email().optional().or(z.literal("")),
  serviceId: z.string().min(1),
  date: z.string().refine(isValidDate),
  startMinute: z.number().int().min(0).max(1439),
  guests: z.number().int().min(1).max(10),
  notes: z.string().trim().max(500).optional().or(z.literal("")),
  therapistIds: z.array(z.string()).optional(),
  bedId: z.string().nullable().optional(),
  confirmNow: z.boolean().optional(),
});

adminReservationsRouter.post(
  "/reservations",
  asyncHandler(async (req, res) => {
    const data = createSchema.parse(req.body);
    const service = await prisma.service.findUnique({ where: { id: data.serviceId } });
    if (!service || !service.isActive) {
      throw new ApiError(404, "Treatment tidak tersedia.", "SERVICE_NOT_FOUND");
    }
    const endMinute = data.startMinute + service.durationMinutes;
    const therapistIds = data.therapistIds ?? [];
    const confirmNow = !!data.confirmNow;

    const check = await checkSlot({
      date: data.date,
      startMinute: data.startMinute,
      endMinute,
      therapistIds: confirmNow ? therapistIds : [],
      bedId: confirmNow ? data.bedId : null,
      requiredTherapists: service.requiredTherapists,
      enforceTherapistCount: confirmNow,
    });
    if (!check.ok) {
      throw new ApiError(409, check.errors[0].message, "SCHEDULE_CONFLICT", check.errors);
    }

    const code = await generateReservationCode();
    const reservation = await prisma.$transaction(async (tx) => {
      const [beds, bedBlocks] = await Promise.all([
        tx.bed.findMany({ orderBy: { name: "asc" } }),
        tx.reservation.findMany({
          where: { date: data.date, status: { in: BLOCKING_STATUSES }, bedId: { not: null } },
          select: { bedId: true, startMinute: true, endMinute: true },
        }),
      ]);
      const preferredBed = data.bedId ? beds.find((bed) => bed.id === data.bedId) : undefined;
      const isFree = (bedId: string) =>
        !bedBlocks.some(
          (r) =>
            r.bedId === bedId &&
            overlaps(data.startMinute, endMinute, r.startMinute, r.endMinute + BED_SPARE_MINUTES),
        );
      const assignedBed =
        preferredBed && isFree(preferredBed.id) ? preferredBed : beds.find((bed) => isFree(bed.id));
      if (!assignedBed) {
        throw new ApiError(
          409,
          `Semua bed terpakai pada jadwal ini, termasuk jeda ${BED_SPARE_MINUTES} menit.`,
          "NO_BED",
        );
      }
      const created = await tx.reservation.create({
        data: {
          code,
          guestName: data.name,
          guestPhone: normalizePhone(data.phone),
          guestEmail: data.email ? data.email.toLowerCase() : null,
          serviceId: service.id,
          date: data.date,
          startMinute: data.startMinute,
          endMinute,
          guests: data.guests,
          notes: data.notes || null,
          status: confirmNow ? "CONFIRMED" : "PENDING",
          paymentStatus: "UNPAID",
          totalAmount: service.price * data.guests,
          requiredTherapists: service.requiredTherapists,
          bedId: assignedBed.id,
          confirmedAt: confirmNow ? new Date() : null,
          therapists: confirmNow
            ? { create: therapistIds.map((id) => ({ therapistId: id })) }
            : undefined,
        },
      });
      await tx.reservationEvent.create({
        data: {
          reservationId: created.id,
          type: "CREATED",
          note: confirmNow
            ? "Reservasi walk-in dibuat dan langsung dikonfirmasi admin."
            : "Reservasi walk-in dibuat oleh admin.",
          actorRole: "ADMIN",
        },
      });
      if (confirmNow) {
        await tx.reservationEvent.create({
          data: {
            reservationId: created.id,
            type: "CONFIRMED",
            note: `Dikonfirmasi dengan ${therapistIds.length} terapis dan bed.`,
            actorRole: "ADMIN",
          },
        });
      }
      await notifyReservation(
        tx,
        created,
        "NEW_RESERVATION",
        confirmNow ? "Reservasi walk-in dikonfirmasi" : "Reservasi walk-in baru",
        `${data.name} · ${service.name} · ${data.date} ${minutesToHHMM(data.startMinute)} WITA.`,
        confirmNow
          ? "Reservasi Anda telah dikonfirmasi oleh admin."
          : "Reservasi Anda diterima dan menunggu konfirmasi admin.",
      );
      return tx.reservation.findUniqueOrThrow({
        where: { id: created.id },
        include: reservationInclude,
      });
    }, { isolationLevel: "Serializable" });

    res.status(201).json({ reservation });
  }),
);

const confirmSchema = z.object({
  bedId: z.string().nullable().optional(),
  withoutEmail: z.boolean().optional(),
  channel: z.enum(["EMAIL", "WHATSAPP"]).optional(),
  therapistIds: z.array(z.string()).max(8).optional(),
});

async function autoAssignSlot(params: {
  date: string;
  startMinute: number;
  endMinute: number;
  requiredTherapists: number;
  excludeReservationId?: string;
  bedId?: string | null;
  fallbackToAnyBed?: boolean;
}) {
  const availability = await getAvailability({
    date: params.date,
    startMinute: params.startMinute,
    endMinute: params.endMinute,
    excludeReservationId: params.excludeReservationId,
  });
  const freeTherapists = availability.therapists.filter((option) => option.available);
  if (freeTherapists.length < params.requiredTherapists) {
    throw new ApiError(
      409,
      `Tidak ada cukup terapis pada jadwal ini (butuh ${params.requiredTherapists}, tersedia ${freeTherapists.length}). Gunakan "Ubah jadwal" untuk memilih waktu lain.`,
      "NO_THERAPIST",
    );
  }
  const preferredBed = params.bedId
    ? availability.beds.find((option) => option.id === params.bedId && option.available)
    : undefined;
  const bed = preferredBed ?? availability.beds.find((option) => option.available);
  if (!bed) {
    throw new ApiError(
      409,
      params.bedId
        ? "Bed yang dipilih tidak tersedia pada jadwal ini. Pilih bed lain."
        : "Semua bed terpakai pada jadwal ini. Gunakan \"Ubah jadwal\" untuk memilih waktu lain.",
      "NO_BED",
    );
  }
  if (params.bedId && !preferredBed && !params.fallbackToAnyBed) {
    throw new ApiError(
      409,
      "Bed yang dipilih tidak tersedia pada jadwal ini. Pilih bed lain.",
      "NO_BED",
    );
  }
  return {
    therapistIds: freeTherapists.slice(0, params.requiredTherapists).map((option) => option.id),
    bedId: bed.id,
  };
}

adminReservationsRouter.post(
  "/reservations/:id/confirm",
  asyncHandler(async (req, res) => {
    const data = confirmSchema.parse(req.body);
    const reservation = await prisma.reservation.findUnique({
      where: { id: String(req.params.id) },
      include: { service: true },
    });
    if (!reservation) throw new ApiError(404, "Reservasi tidak ditemukan.", "NOT_FOUND");
    if (["REJECTED", "CANCELLED", "COMPLETED"].includes(reservation.status)) {
      throw new ApiError(409, "Reservasi ini tidak dapat dikonfirmasi ulang.", "INVALID_STATUS");
    }

    // Serialisasi penugasan per tanggal agar dua konfirmasi bersamaan tidak
    // mengambil terapis/bed yang sama.
    const { assignment, previous, previousBedId } = await withKeyLock(
      `booking:${reservation.date}`,
      async () => {
        const manualTherapists = data.therapistIds
          ? [...new Set(data.therapistIds)]
          : null;
        if (manualTherapists && manualTherapists.length !== data.therapistIds?.length) {
          throw new ApiError(400, "Terapis tidak boleh dipilih dua kali.", "DUPLICATE_THERAPIST");
        }
        if (manualTherapists && manualTherapists.length !== reservation.requiredTherapists) {
          throw new ApiError(
            400,
            `Treatment ini membutuhkan tepat ${reservation.requiredTherapists} terapis.`,
            "THERAPIST_COUNT",
          );
        }

        const chosenBedId = data.bedId === undefined ? reservation.bedId : data.bedId;
        let assignment: { therapistIds: string[]; bedId: string };
        if (manualTherapists) {
          if (!chosenBedId) {
            throw new ApiError(400, "Pilih bed terlebih dahulu.", "BED_REQUIRED");
          }
          const check = await checkSlot({
            date: reservation.date,
            startMinute: reservation.startMinute,
            endMinute: reservation.endMinute,
            therapistIds: manualTherapists,
            bedId: chosenBedId,
            excludeReservationId: reservation.id,
            requiredTherapists: reservation.requiredTherapists,
            enforceTherapistCount: true,
          });
          if (!check.ok) {
            throw new ApiError(409, check.errors[0].message, "SCHEDULE_CONFLICT", check.errors);
          }
          assignment = { therapistIds: manualTherapists, bedId: chosenBedId };
        } else {
          assignment = await autoAssignSlot({
            date: reservation.date,
            startMinute: reservation.startMinute,
            endMinute: reservation.endMinute,
            requiredTherapists: reservation.requiredTherapists,
            excludeReservationId: reservation.id,
            bedId: data.bedId || null,
          });
        }

        const previous = await prisma.reservationTherapist.findMany({
          where: { reservationId: reservation.id },
          select: { therapistId: true },
        });
        const previousBedId = reservation.bedId;

        // Stage the auto-assignment so the confirmation message can include therapist and bed details.
        await prisma.$transaction(async (tx) => {
          await tx.reservationTherapist.deleteMany({ where: { reservationId: reservation.id } });
          await tx.reservation.update({
            where: { id: reservation.id },
            data: {
              bedId: assignment.bedId,
              therapists: {
                create: assignment.therapistIds.map((therapistId) => ({ therapistId })),
              },
            },
          });
        });

        return { assignment, previous, previousBedId };
      },
    );

    // Konfirmasi tanpa email: dipakai alur WhatsApp (pesan disiapkan admin,
    // status dicatat hanya setelah admin menekan tombol konfirmasi).
    if (data.withoutEmail || data.channel === "WHATSAPP") {
      const viaWhatsapp = data.channel === "WHATSAPP";
      const updated = await prisma.$transaction(async (tx) => {
        const result = await tx.reservation.update({
          where: { id: reservation.id },
          data: {
            status: "CONFIRMED",
            confirmedAt: reservation.confirmedAt ?? new Date(),
          },
          include: reservationInclude,
        });
        await tx.reservationEvent.create({
          data: {
            reservationId: reservation.id,
            type: "CONFIRMED",
            note: viaWhatsapp
              ? "Dikonfirmasi via WhatsApp setelah pesan konfirmasi disiapkan/dikirim admin."
              : "Dikonfirmasi admin tanpa email.",
            actorRole: "ADMIN",
          },
        });
        await notifyReservation(
          tx,
          result,
          "CONFIRMED",
          "Reservasi dikonfirmasi",
          `${result.guestName} · ${result.code} · ${minutesToHHMM(result.startMinute)} WITA.`,
          `Reservasi ${result.code} telah dikonfirmasi. Silakan hubungi spa bila perlu detail jadwal.`,
        );
        return result;
      });
      res.json({
        reservation: updated,
        message: viaWhatsapp
          ? "Reservasi dikonfirmasi via WhatsApp."
          : "Reservasi dikonfirmasi tanpa email. Hubungi pelanggan secara manual.",
        email: { status: "SKIPPED", message: "Konfirmasi tanpa email." },
      });
      return;
    }

    const email = await sendBookingConfirmationEmail(reservation.id);

    if (email.status !== "SENT" && email.status !== "ALREADY_SENT") {
      // Email must be delivered before a booking becomes Confirm. Restore the previous assignment.
      await prisma.$transaction(async (tx) => {
        await tx.reservationTherapist.deleteMany({ where: { reservationId: reservation.id } });
        if (previous.length > 0) {
          await tx.reservationTherapist.createMany({
            data: previous.map((row) => ({ reservationId: reservation.id, therapistId: row.therapistId })),
          });
        }
        await tx.reservation.update({
          where: { id: reservation.id },
          data: { bedId: previousBedId },
        });
      });
      throw new ApiError(
        502,
        `Email konfirmasi belum terkirim: ${email.message} Status reservasi tetap Unconfirm.`,
        "EMAIL_NOT_SENT",
        { emailStatus: email.status },
      );
    }

    const updated = await prisma.$transaction(async (tx) => {
      const result = await tx.reservation.update({
        where: { id: reservation.id },
        data: {
          status: "CONFIRMED",
          confirmedAt: reservation.confirmedAt ?? new Date(),
        },
        include: reservationInclude,
      });
      const therapistNames = result.therapists.map((row) => row.therapist.name).join(", ");
      await tx.reservationEvent.create({
        data: {
          reservationId: reservation.id,
          type: "CONFIRMED",
          note: `Email konfirmasi terkirim. Terapis otomatis: ${therapistNames || "-"} · ${result.bed?.name ?? "bed"}.`,
          actorRole: "ADMIN",
        },
      });
      await notifyReservation(
        tx,
        result,
        "CONFIRMED",
        "Reservasi dikonfirmasi",
        `${result.guestName} · ${result.code} · ${minutesToHHMM(result.startMinute)} WITA.`,
        `Reservasi ${result.code} telah dikonfirmasi. Email konfirmasi sudah dikirim.`,
      );
      return result;
    });

    res.json({
      reservation: updated,
      message: "Email konfirmasi terkirim. Status reservasi menjadi Confirm.",
      email,
    });
  }),
);

adminReservationsRouter.post(
  "/reservations/:id/reject",
  asyncHandler(async (req, res) => {
    const data = z.object({ reason: z.string().trim().min(3).max(240) }).parse(req.body);
    const reservation = await prisma.reservation.findUnique({ where: { id: String(req.params.id) } });
    if (!reservation) throw new ApiError(404, "Reservasi tidak ditemukan.", "NOT_FOUND");
    if (["REJECTED", "CANCELLED", "COMPLETED"].includes(reservation.status)) {
      throw new ApiError(409, "Reservasi sudah selesai/ditolak/dibatalkan.", "INVALID_STATUS");
    }
    if (reservation.paymentStatus === "PAID") {
      throw new ApiError(409, "Reservasi yang sudah dibayar tidak dapat ditolak.", "PAYMENT_RECORDED");
    }
    const updated = await prisma.$transaction(async (tx) => {
      const result = await tx.reservation.update({
        where: { id: reservation.id },
        data: {
          status: "REJECTED",
          rejectedAt: new Date(),
          rejectionReason: data.reason,
          bedId: null,
          therapists: { deleteMany: {} },
        },
        include: reservationInclude,
      });
      await tx.reservationEvent.create({
        data: {
          reservationId: reservation.id,
          type: "REJECTED",
          note: data.reason,
          actorRole: "ADMIN",
        },
      });
      await notifyReservation(
        tx,
        result,
        "REJECTED",
        "Reservasi ditolak",
        `${result.guestName} · ${result.code}. Alasan: ${data.reason}`,
        `Reservasi ${result.code} tidak dapat dipenuhi. Alasan: ${data.reason}`,
      );
      return result;
    });
    res.json({ reservation: updated, message: "Reservasi ditolak." });
  }),
);

const rescheduleSchema = z.object({
  date: z.string().refine(isValidDate),
  startMinute: z.number().int().min(0).max(1439),
  bedId: z.string().nullable().optional(),
});

adminReservationsRouter.post(
  "/reservations/:id/reschedule",
  asyncHandler(async (req, res) => {
    const data = rescheduleSchema.parse(req.body);
    const reservation = await prisma.reservation.findUnique({
      where: { id: String(req.params.id) },
      include: { service: true },
    });
    if (!reservation) throw new ApiError(404, "Reservasi tidak ditemukan.", "NOT_FOUND");
    if (["REJECTED", "CANCELLED", "COMPLETED"].includes(reservation.status)) {
      throw new ApiError(409, "Reservasi ini tidak dapat dijadwalkan ulang.", "INVALID_STATUS");
    }
    const endMinute = data.startMinute + reservation.service.durationMinutes;
    const wasConfirmed = ["CONFIRMED", "RESCHEDULED"].includes(reservation.status);

    const settings = await getSettings();
    if (data.date < todayInZone()) {
      throw new ApiError(409, "Tanggal reservasi tidak boleh di masa lalu.", "PAST_DATE");
    }
    if (data.startMinute < settings.openMinute || endMinute > settings.closeMinute) {
      throw new ApiError(
        409,
        `Jadwal harus berada dalam jam operasional ${minutesToHHMM(settings.openMinute)}–${minutesToHHMM(settings.closeMinute)} WITA.`,
        "OUTSIDE_OPERATING_HOURS",
      );
    }

    let assignedBedId: string | null = null;

    if (!wasConfirmed) {
      // Pending: validate the new slot (operating hours) and make sure a bed is still free,
      // including the spare time after existing services.
      const existingTherapists = await prisma.reservationTherapist.findMany({
        where: { reservationId: reservation.id },
        select: { therapistId: true },
      });
      const therapistIds = existingTherapists.map((row) => row.therapistId);
      const check = await checkSlot({
        date: data.date,
        startMinute: data.startMinute,
        endMinute,
        excludeReservationId: reservation.id,
        requiredTherapists: reservation.requiredTherapists,
        therapistIds,
        enforceTherapistCount: therapistIds.length > 0,
      });
      if (!check.ok) {
        throw new ApiError(409, check.errors[0].message, "SCHEDULE_CONFLICT", check.errors);
      }
      const [beds, bedBlocks] = await Promise.all([
        prisma.bed.findMany({ orderBy: { name: "asc" } }),
        prisma.reservation.findMany({
          where: {
            date: data.date,
            status: { in: BLOCKING_STATUSES },
            bedId: { not: null },
            id: { not: reservation.id },
          },
          select: { bedId: true, startMinute: true, endMinute: true },
        }),
      ]);
      const isFree = (bedId: string) =>
        bedBlocks.every(
          (r) =>
            r.bedId !== bedId ||
            !overlaps(data.startMinute, endMinute, r.startMinute, r.endMinute + BED_SPARE_MINUTES),
        );
      // Pertahankan bed lama bila masih kosong; jika tidak, pilih bed lain
      // yang benar-benar kosong pada jadwal baru.
      const freeBed =
        beds.find((bed) => bed.id === reservation.bedId && isFree(bed.id)) ??
        beds.find((bed) => isFree(bed.id));
      if (!freeBed) {
        throw new ApiError(
          409,
          `Semua bed terpakai pada jadwal baru, termasuk jeda ${BED_SPARE_MINUTES} menit. Pilih jam lain.`,
          "NO_BED",
        );
      }
      assignedBedId = freeBed.id;
    }

    const assignment = wasConfirmed
      ? await autoAssignSlot({
          date: data.date,
          startMinute: data.startMinute,
          endMinute,
          requiredTherapists: reservation.requiredTherapists,
          excludeReservationId: reservation.id,
          bedId: data.bedId === undefined ? reservation.bedId : data.bedId,
          fallbackToAnyBed: true,
        })
      : null;

    const updated = await prisma.$transaction(async (tx) => {
      const result = await tx.reservation.update({
        where: { id: reservation.id },
        data: {
          date: data.date,
          startMinute: data.startMinute,
          endMinute,
          status: wasConfirmed ? "RESCHEDULED" : "PENDING",
          ...(assignment
            ? {
                bedId: assignment.bedId,
                therapists: {
                  deleteMany: {},
                  create: assignment.therapistIds.map((therapistId) => ({ therapistId })),
                },
              }
            : assignedBedId
              ? { bedId: assignedBedId }
              : {}),
        },
        include: reservationInclude,
      });
      await tx.reservationEvent.create({
        data: {
          reservationId: reservation.id,
          type: "RESCHEDULED",
          note: `Jadwal diubah ke ${data.date} ${minutesToHHMM(data.startMinute)} WITA.`,
          actorRole: "ADMIN",
        },
      });
      await notifyReservation(
        tx,
        result,
        "RESCHEDULED",
        "Jadwal reservasi diubah",
        `${result.guestName} · ${result.code} · ${data.date} ${minutesToHHMM(data.startMinute)} WITA.`,
        `Jadwal reservasi ${result.code} diubah ke ${data.date} pukul ${minutesToHHMM(data.startMinute)} WITA.`,
      );
      return result;
    });

    res.json({ reservation: updated, message: "Jadwal reservasi diperbarui." });
  }),
);

// Edit package/treatment reservasi. Harga, durasi, total tagihan, dan
// kebutuhan terapis dihitung ulang dari layanan yang dipilih.
const editServiceSchema = z.object({ serviceId: z.string().min(1) });

adminReservationsRouter.post(
  "/reservations/:id/service",
  asyncHandler(async (req, res) => {
    const data = editServiceSchema.parse(req.body);
    const reservation = await prisma.reservation.findUnique({
      where: { id: String(req.params.id) },
      include: { service: true, payment: true, therapists: true },
    });
    if (!reservation) throw new ApiError(404, "Reservasi tidak ditemukan.", "NOT_FOUND");
    if (["REJECTED", "CANCELLED", "COMPLETED"].includes(reservation.status)) {
      throw new ApiError(409, "Reservasi ini tidak dapat diubah.", "INVALID_STATUS");
    }
    if (reservation.paymentStatus === "PAID" || reservation.payment) {
      throw new ApiError(
        409,
        "Reservasi yang sudah memiliki pembayaran tidak dapat diubah layanannya. Batalkan pembayaran terlebih dahulu.",
        "PAYMENT_RECORDED",
      );
    }
    const service = await prisma.service.findUnique({ where: { id: data.serviceId } });
    if (!service || !service.isActive) {
      throw new ApiError(404, "Treatment tidak tersedia.", "SERVICE_NOT_FOUND");
    }
    if (service.id === reservation.serviceId) {
      const current = await prisma.reservation.findUniqueOrThrow({
        where: { id: reservation.id },
        include: reservationInclude,
      });
      return res.json({ reservation: current, message: "Treatment tidak berubah." });
    }

    const endMinute = reservation.startMinute + service.durationMinutes;
    const wasConfirmed = ["CONFIRMED", "RESCHEDULED"].includes(reservation.status);
    const check = await checkSlot({
      date: reservation.date,
      startMinute: reservation.startMinute,
      endMinute,
      excludeReservationId: reservation.id,
      bedId: reservation.bedId,
      requiredTherapists: service.requiredTherapists,
    });
    const fatal = check.errors.filter((error) => error.field !== "therapistIds");
    if (fatal.length > 0) {
      throw new ApiError(409, fatal[0].message, "SCHEDULE_CONFLICT", check.errors);
    }

    const availability = await getAvailability({
      date: reservation.date,
      startMinute: reservation.startMinute,
      endMinute,
      excludeReservationId: reservation.id,
    });
    const availableIds = new Set(availability.therapists.filter((t) => t.available).map((t) => t.id));
    const keep = reservation.therapists
      .map((row) => row.therapistId)
      .filter((id) => availableIds.has(id));
    const chosen = [...keep];
    if (wasConfirmed && chosen.length < service.requiredTherapists) {
      for (const therapist of availability.therapists) {
        if (chosen.length >= service.requiredTherapists) break;
        if (therapist.available && !chosen.includes(therapist.id)) chosen.push(therapist.id);
      }
    }
    if (wasConfirmed && chosen.length < service.requiredTherapists) {
      throw new ApiError(
        409,
        `Tidak ada cukup terapis untuk treatment ini pada jadwal tersebut (butuh ${service.requiredTherapists}, tersedia ${chosen.length}). Gunakan "Ubah jadwal" terlebih dahulu.`,
        "NO_THERAPIST",
      );
    }

    let bedId = reservation.bedId;
    if (wasConfirmed) {
      const currentBed = availability.beds.find((b) => b.id === reservation.bedId);
      if (!currentBed?.available) {
        bedId = availability.beds.find((b) => b.available)?.id ?? null;
        if (!bedId) {
          throw new ApiError(
            409,
            "Tidak ada bed tersedia untuk durasi treatment baru. Gunakan \"Ubah jadwal\" terlebih dahulu.",
            "NO_BED",
          );
        }
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      const result = await tx.reservation.update({
        where: { id: reservation.id },
        data: {
          serviceId: service.id,
          endMinute,
          totalAmount: service.price * reservation.guests,
          requiredTherapists: service.requiredTherapists,
          bedId,
          ...(wasConfirmed
            ? {
                therapists: {
                  deleteMany: {},
                  create: chosen.map((therapistId) => ({ therapistId })),
                },
              }
            : {}),
        },
        include: reservationInclude,
      });
      await tx.reservationEvent.create({
        data: {
          reservationId: reservation.id,
          type: "SERVICE_CHANGED",
          note: `Treatment diubah dari ${reservation.service.name} menjadi ${service.name}. Total tagihan diperbarui menjadi Rp${(service.price * reservation.guests).toLocaleString("id-ID")}.`,
          actorRole: "ADMIN",
        },
      });
      return result;
    });

    res.json({ reservation: updated, message: "Treatment dan total tagihan diperbarui." });
  }),
);

// Tetapkan / ganti terapis yang bertugas pada reservasi.
const assignTherapistsSchema = z.object({
  therapistIds: z.array(z.string()).max(8),
  bedId: z.string().min(1).nullable().optional(),
});

adminReservationsRouter.post(
  "/reservations/:id/therapists",
  asyncHandler(async (req, res) => {
    const data = assignTherapistsSchema.parse(req.body);
    const unique = [...new Set(data.therapistIds)];
    if (unique.length !== data.therapistIds.length) {
      throw new ApiError(400, "Terapis tidak boleh dipilih dua kali.", "DUPLICATE_THERAPIST");
    }
    const reservation = await prisma.reservation.findUnique({
      where: { id: String(req.params.id) },
      include: { service: true },
    });
    if (!reservation) throw new ApiError(404, "Reservasi tidak ditemukan.", "NOT_FOUND");
    if (["REJECTED", "CANCELLED", "COMPLETED"].includes(reservation.status)) {
      throw new ApiError(409, "Reservasi ini tidak dapat diubah terapisnya.", "INVALID_STATUS");
    }
    if (unique.length !== reservation.requiredTherapists) {
      throw new ApiError(
        400,
        `Treatment ini membutuhkan tepat ${reservation.requiredTherapists} terapis.`,
        "THERAPIST_COUNT",
      );
    }

    const check = await checkSlot({
      date: reservation.date,
      startMinute: reservation.startMinute,
      endMinute: reservation.endMinute,
      therapistIds: unique,
      bedId: data.bedId === undefined ? reservation.bedId : data.bedId,
      excludeReservationId: reservation.id,
      requiredTherapists: reservation.requiredTherapists,
      enforceTherapistCount: true,
    });
    if (!check.ok) {
      throw new ApiError(409, check.errors[0].message, "SCHEDULE_CONFLICT", check.errors);
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.reservationTherapist.deleteMany({ where: { reservationId: reservation.id } });
      if (unique.length > 0) {
        await tx.reservationTherapist.createMany({
          data: unique.map((therapistId) => ({ reservationId: reservation.id, therapistId })),
        });
      }
      const result = await tx.reservation.update({
        where: { id: reservation.id },
        data: {
          ...(data.bedId !== undefined ? { bedId: data.bedId || null } : {}),
        },
        include: reservationInclude,
      });
      await tx.reservationEvent.create({
        data: {
          reservationId: reservation.id,
          type: "THERAPIST_ASSIGNED",
          note: `Penugasan disimpan. Terapis: ${result.therapists.map((row) => row.therapist.name).join(", ") || "-"}. Bed: ${result.bed?.name ?? "-"}.`,
          actorRole: "ADMIN",
        },
      });
      return result;
    });

    res.json({ reservation: updated, message: "Bed dan terapis berhasil diperbarui." });
  }),
);

adminReservationsRouter.post(
  "/reservations/:id/complete",
  asyncHandler(async (req, res) => {
    const reservation = await prisma.reservation.findUnique({ where: { id: String(req.params.id) } });
    if (!reservation) throw new ApiError(404, "Reservasi tidak ditemukan.", "NOT_FOUND");
    if (!["CONFIRMED", "RESCHEDULED"].includes(reservation.status)) {
      throw new ApiError(
        409,
        "Hanya reservasi yang sudah dikonfirmasi yang dapat diselesaikan.",
        "INVALID_STATUS",
      );
    }
    if (reservation.paymentStatus !== "PAID") {
      throw new ApiError(
        409,
        "Pembayaran harus dicatat terlebih dahulu sebelum layanan ditandai selesai.",
        "PAYMENT_REQUIRED",
      );
    }
    const updated = await prisma.$transaction(async (tx) => {
      const result = await tx.reservation.update({
        where: { id: reservation.id },
        data: { status: "COMPLETED", completedAt: new Date() },
        include: reservationInclude,
      });
      await tx.reservationEvent.create({
        data: {
          reservationId: reservation.id,
          type: "COMPLETED",
          note: "Layanan ditandai selesai oleh admin.",
          actorRole: "ADMIN",
        },
      });
      await notifyReservation(
        tx,
        result,
        "COMPLETED",
        "Layanan selesai",
        `${result.guestName} · ${result.code} telah ditandai selesai.`,
        `Layanan reservasi ${result.code} telah selesai. Terima kasih telah berkunjung.`,
      );
      return result;
    });
    res.json({ reservation: updated, message: "Reservasi ditandai selesai." });
  }),
);

adminReservationsRouter.post(
  "/reservations/:id/cancel",
  asyncHandler(async (req, res) => {
    const data = z.object({ reason: z.string().trim().min(3).max(240) }).parse(req.body);
    const reservation = await prisma.reservation.findUnique({ where: { id: String(req.params.id) } });
    if (!reservation) throw new ApiError(404, "Reservasi tidak ditemukan.", "NOT_FOUND");
    if (["REJECTED", "CANCELLED", "COMPLETED"].includes(reservation.status)) {
      throw new ApiError(409, "Reservasi ini tidak dapat dibatalkan.", "INVALID_STATUS");
    }
    if (reservation.paymentStatus === "PAID") {
      throw new ApiError(
        409,
        "Reservasi yang sudah dibayar tidak dapat dibatalkan. Batalkan catatan pembayaran terlebih dahulu.",
        "PAYMENT_RECORDED",
      );
    }
    const updated = await prisma.$transaction(async (tx) => {
      const result = await tx.reservation.update({
        where: { id: reservation.id },
        data: {
          status: "CANCELLED",
          cancelledAt: new Date(),
          cancelReason: data.reason,
          bedId: null,
          therapists: { deleteMany: {} },
        },
        include: reservationInclude,
      });
      await tx.reservationEvent.create({
        data: {
          reservationId: reservation.id,
          type: "CANCELLED",
          note: data.reason,
          actorRole: "ADMIN",
        },
      });
      await notifyReservation(
        tx,
        result,
        "CANCELLED",
        "Reservasi dibatalkan oleh admin",
        `${result.guestName} · ${result.code}. Alasan: ${data.reason}`,
        `Reservasi ${result.code} dibatalkan oleh admin. Alasan: ${data.reason}. Silakan hubungi spa bila perlu.`,
      );
      return result;
    });
    res.json({ reservation: updated, message: "Reservasi dibatalkan." });
  }),
);

const paymentSchema = z.object({
  amount: z.number().int().min(0),
  method: z.enum(["CASH", "DEBIT", "CREDIT"]),
  paidAt: z.string().datetime().optional(),
});

adminReservationsRouter.post(
  "/reservations/:id/payment",
  asyncHandler(async (req, res) => {
    const data = paymentSchema.parse(req.body);
    const session = (req as typeof req & { user?: { id: string } }).user;
    const admin = await prisma.user.findFirst({ where: { role: "ADMIN", isActive: true } });
    const adminId = session?.id ?? admin?.id;
    if (!adminId) throw new ApiError(500, "Akun admin tidak ditemukan.", "NO_ADMIN");

    const reservation = await prisma.reservation.findUnique({ where: { id: String(req.params.id) } });
    if (!reservation) throw new ApiError(404, "Reservasi tidak ditemukan.", "NOT_FOUND");
    if (["REJECTED", "CANCELLED"].includes(reservation.status)) {
      throw new ApiError(409, "Reservasi yang ditolak/dibatalkan tidak dapat dibayar.", "INVALID_STATUS");
    }
    if (reservation.status === "PENDING") {
      throw new ApiError(
        409,
        "Konfirmasi booking terlebih dahulu sebelum mencatat pembayaran.",
        "NOT_CONFIRMED",
      );
    }
    if (data.amount !== reservation.totalAmount) {
      throw new ApiError(
        400,
        `Nominal pembayaran harus sama dengan total reservasi (Rp${reservation.totalAmount.toLocaleString("id-ID")}).`,
        "AMOUNT_MISMATCH",
      );
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.payment.upsert({
        where: { reservationId: reservation.id },
        create: {
          reservationId: reservation.id,
          amount: data.amount,
          method: data.method,
          paidAt: data.paidAt ? new Date(data.paidAt) : new Date(),
          recordedByUserId: adminId,
        },
        update: {
          amount: data.amount,
          method: data.method,
          paidAt: data.paidAt ? new Date(data.paidAt) : new Date(),
          recordedByUserId: adminId,
        },
      });
      const result = await tx.reservation.update({
        where: { id: reservation.id },
        data: { paymentStatus: "PAID" },
        include: reservationInclude,
      });
      await tx.reservationEvent.create({
        data: {
          reservationId: reservation.id,
          type: "PAYMENT",
          note: `Pembayaran ${data.method} sebesar Rp${data.amount.toLocaleString("id-ID")} dicatat.`,
          actorRole: "ADMIN",
        },
      });
      await notifyReservation(
        tx,
        result,
        "PAYMENT",
        "Pembayaran dicatat",
        `${result.guestName} · ${result.code} · ${data.method} Rp${data.amount.toLocaleString("id-ID")}.`,
        `Pembayaran reservasi ${result.code} sebesar Rp${data.amount.toLocaleString("id-ID")} telah dicatat. Status Pembayaran: Sudah Dibayar.`,
      );
      return result;
    });
    res.json({ reservation: updated, message: "Pembayaran dicatat sebagai Sudah Dibayar." });
  }),
);

adminReservationsRouter.delete(
  "/reservations/:id/payment",
  asyncHandler(async (req, res) => {
    const reservation = await prisma.reservation.findUnique({
      where: { id: String(req.params.id) },
      include: { payment: true },
    });
    if (!reservation) throw new ApiError(404, "Reservasi tidak ditemukan.", "NOT_FOUND");
    if (!reservation.payment) throw new ApiError(404, "Belum ada pembayaran.", "NOT_FOUND");
    if (reservation.status === "COMPLETED") {
      throw new ApiError(
        409,
        "Pembayaran reservasi yang sudah selesai tidak dapat dibatalkan. Hubungi pemilik spa bila perlu koreksi.",
        "PAID_RESERVATION_COMPLETED",
      );
    }
    const updated = await prisma.$transaction(async (tx) => {
      await tx.payment.delete({ where: { reservationId: reservation.id } });
      const result = await tx.reservation.update({
        where: { id: reservation.id },
        data: { paymentStatus: "UNPAID" },
        include: reservationInclude,
      });
      await tx.reservationEvent.create({
        data: {
          reservationId: reservation.id,
          type: "PAYMENT",
          note: "Catatan pembayaran dibatalkan oleh admin.",
          actorRole: "ADMIN",
        },
      });
      return result;
    });
    res.json({ reservation: updated, message: "Catatan pembayaran dibatalkan." });
  }),
);

adminReservationsRouter.delete(
  "/reservations/:id",
  asyncHandler(async (req, res) => {
    const reservation = await prisma.reservation.findUnique({
      where: { id: String(req.params.id) },
      include: { payment: true },
    });
    if (!reservation) throw new ApiError(404, "Reservasi tidak ditemukan.", "NOT_FOUND");
    if (reservation.payment) {
      throw new ApiError(
        409,
        "Reservasi dengan catatan pembayaran tidak dapat dihapus. Batalkan pembayaran terlebih dahulu.",
        "PAYMENT_RECORDED",
      );
    }
    await prisma.reservation.delete({ where: { id: reservation.id } });
    res.json({ ok: true, message: `Reservasi ${reservation.code} dihapus.` });
  }),
);

adminReservationsRouter.get(
  "/reservations/:id/code-preview",
  asyncHandler(async (_req, res) => {
    res.json({ note: "Kode dibuat otomatis saat reservasi disimpan." });
  }),
);

export function assertAdminTimeWindow(date: string) {
  if (date < todayInZone()) {
    throw new ApiError(400, "Tanggal sudah lewat.", "PAST_DATE");
  }
  const settingsPromise = getSettings();
  return settingsPromise;
}
