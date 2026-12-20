import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { ApiError, asyncHandler } from "../lib/http.js";
import { requireUser } from "../lib/auth.js";
import { reservationInclude } from "../lib/include.js";
import { getSettings } from "../lib/reservation.js";
import { nowMinutesInZone, todayInZone } from "../lib/time.js";
import { createNotification } from "../lib/notifications.js";

export const customerRouter = Router();

customerRouter.use(async (req, _res, next) => {
  try {
    await requireUser(req);
    next();
  } catch (error) {
    next(error);
  }
});

// Akses riwayat hanya untuk reservasi yang memang dibuat oleh akun ini.
// Reservasi tamu (tanpa akun) tetap dapat dilacak lewat /lacak dengan
// kode reservasi + nomor telepon, sehingga nomor telepon saja tidak bisa
// dipakai untuk mengklaim reservasi orang lain.
async function customerReservations(userId: string) {
  return prisma.reservation.findMany({
    where: { customerId: userId },
    include: reservationInclude,
    orderBy: [{ date: "desc" }, { startMinute: "desc" }],
  });
}

async function ownedReservation(userId: string, id: string) {
  const reservation = await prisma.reservation.findUnique({
    where: { id },
    include: reservationInclude,
  });
  if (!reservation) throw new ApiError(404, "Reservasi tidak ditemukan.", "NOT_FOUND");
  if (reservation.customerId !== userId) {
    throw new ApiError(403, "Anda tidak berhak mengakses reservasi ini.", "FORBIDDEN");
  }
  return reservation;
}

customerRouter.get(
  "/reservations",
  asyncHandler(async (req, res) => {
    const session = await requireUser(req);
    const reservations = await customerReservations(session.id);
    res.json({ reservations });
  }),
);

customerRouter.get(
  "/reservations/:id",
  asyncHandler(async (req, res) => {
    const session = await requireUser(req);
    const reservation = await ownedReservation(session.id, String(req.params.id));
    res.json({ reservation });
  }),
);

customerRouter.post(
  "/reservations/:id/cancel",
  asyncHandler(async (req, res) => {
    const session = await requireUser(req);
    const reservation = await ownedReservation(session.id, String(req.params.id));
    const data = z
      .object({ reason: z.string().trim().max(240).optional().or(z.literal("")) })
      .parse(req.body ?? {});

    if (!["PENDING", "CONFIRMED", "RESCHEDULED"].includes(reservation.status)) {
      throw new ApiError(
        409,
        "Reservasi dengan status ini tidak dapat dibatalkan.",
        "INVALID_STATUS",
      );
    }
    if (reservation.paymentStatus === "PAID") {
      throw new ApiError(
        409,
        "Reservasi yang sudah dibayar tidak dapat dibatalkan sendiri. Hubungi admin spa.",
        "PAYMENT_RECORDED",
      );
    }

    const today = todayInZone();
    if (reservation.date < today) {
      throw new ApiError(409, "Reservasi yang sudah lewat tidak dapat dibatalkan.", "PAST");
    }
    if (reservation.date === today && reservation.startMinute <= nowMinutesInZone()) {
      throw new ApiError(
        409,
        "Reservasi hari ini yang sudah dimulai tidak dapat dibatalkan.",
        "ALREADY_STARTED",
      );
    }

    const settings = await getSettings();
    let policyNote = "Dibatalkan oleh pelanggan.";
    if (settings.cancellationCutoffHours != null) {
      const minutesUntil =
        reservation.date === today
          ? reservation.startMinute - nowMinutesInZone()
          : Number.POSITIVE_INFINITY;
      if (minutesUntil < settings.cancellationCutoffHours * 60) {
        throw new ApiError(
          409,
          `Pembatalan mandiri hanya dapat dilakukan lebih dari ${settings.cancellationCutoffHours} jam sebelum jadwal.`,
          "CUTOFF_PASSED",
        );
      }
      policyNote = `Dibatalkan lebih dari ${settings.cancellationCutoffHours} jam sebelum jadwal.`;
    }

    const updated = await prisma.$transaction(async (tx) => {
      const result = await tx.reservation.update({
        where: { id: reservation.id },
        data: {
          status: "CANCELLED",
          cancelledAt: new Date(),
          cancelReason: data.reason || "Dibatalkan oleh pelanggan",
        },
        include: reservationInclude,
      });
      await tx.reservationEvent.create({
        data: {
          reservationId: reservation.id,
          type: "CANCELLED",
          note: `${policyNote}${data.reason ? ` Alasan: ${data.reason}` : ""}`,
          actorRole: "CUSTOMER",
        },
      });
      await createNotification(tx, {
        recipientRole: "ADMIN",
        reservationId: reservation.id,
        reservationCode: reservation.code,
        type: "CANCELLED",
        title: "Reservasi dibatalkan pelanggan",
        message: `${reservation.guestName} · ${reservation.code} · ${reservation.date}.${data.reason ? ` Alasan: ${data.reason}` : ""}`,
      });
      return result;
    });

    res.json({ reservation: updated, message: "Reservasi berhasil dibatalkan." });
  }),
);
