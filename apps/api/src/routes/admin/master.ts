import { Router } from "express";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma.js";
import { ApiError, asyncHandler } from "../../lib/http.js";
import { getSettings, BED_SPARE_MINUTES, BLOCKING_STATUSES } from "../../lib/reservation.js";
import { isValidDate, minutesToHHMM, nowMinutesInZone, todayInZone, weekdayOf } from "../../lib/time.js";
import { normalizePhone } from "../../lib/phone.js";
import { currentUser } from "../../lib/auth.js";
import { reservationInclude } from "../../lib/include.js";

export const adminMasterRouter = Router();

const scheduleSchema = z.object({
  dayOfWeek: z.number().int().min(0).max(6),
  startMinute: z.number().int().min(0).max(1439),
  endMinute: z.number().int().min(1).max(1440),
});

function validateSchedules(schedules: z.infer<typeof scheduleSchema>[]) {
  for (const s of schedules) {
    if (s.endMinute <= s.startMinute) {
      throw new ApiError(400, "Jam selesai harus setelah jam mulai.", "INVALID_SCHEDULE");
    }
  }
  const seen = new Set<number>();
  for (const s of schedules) {
    if (seen.has(s.dayOfWeek)) {
      throw new ApiError(400, "Satu hari hanya boleh memiliki satu blok jam kerja.", "INVALID_SCHEDULE");
    }
    seen.add(s.dayOfWeek);
  }
}

async function replaceSchedules(
  tx: Prisma.TransactionClient,
  therapistId: string,
  schedules: z.infer<typeof scheduleSchema>[],
) {
  await tx.therapistSchedule.deleteMany({ where: { therapistId } });
  if (schedules.length > 0) {
    await tx.therapistSchedule.createMany({
      data: schedules.map((s) => ({ ...s, therapistId })),
    });
  }
}

// ----------------------------- THERAPISTS -----------------------------
adminMasterRouter.get(
  "/therapists",
  asyncHandler(async (_req, res) => {
    const today = todayInZone();
    const therapists = await prisma.therapist.findMany({
      orderBy: [{ isActive: "desc" }, { name: "asc" }],
      include: {
        schedules: { orderBy: { dayOfWeek: "asc" } },
        timeOffs: { where: { date: { gte: today } }, orderBy: { date: "asc" }, take: 10 },
        assignments: {
          where: { reservation: { date: today, status: { in: ["CONFIRMED", "RESCHEDULED"] } } },
          include: {
            reservation: {
              select: { id: true, code: true, service: true, startMinute: true, endMinute: true, status: true, paymentStatus: true },
            },
          },
        },
      },
    });
    res.json({ therapists });
  }),
);

adminMasterRouter.post(
  "/therapists",
  asyncHandler(async (req, res) => {
    const data = z
      .object({
        name: z.string().trim().min(2).max(80),
        phone: z.string().trim().max(24).optional().or(z.literal("")),
        notes: z.string().trim().max(240).optional().or(z.literal("")),
        isActive: z.boolean().optional(),
        schedules: z.array(scheduleSchema).optional(),
      })
      .parse(req.body);
    if (data.schedules) validateSchedules(data.schedules);
    const therapist = await prisma.$transaction(async (tx) => {
      const created = await tx.therapist.create({
        data: {
          name: data.name,
          phone: data.phone || null,
          notes: data.notes || null,
          isActive: data.isActive ?? true,
        },
      });
      if (data.schedules) await replaceSchedules(tx, created.id, data.schedules);
      return tx.therapist.findUniqueOrThrow({
        where: { id: created.id },
        include: { schedules: true },
      });
    });
    res.status(201).json({ therapist });
  }),
);

adminMasterRouter.patch(
  "/therapists/:id",
  asyncHandler(async (req, res) => {
    const data = z
      .object({
        name: z.string().trim().min(2).max(80).optional(),
        phone: z.string().trim().max(24).nullable().optional(),
        notes: z.string().trim().max(240).nullable().optional(),
        isActive: z.boolean().optional(),
        schedules: z.array(scheduleSchema).optional(),
      })
      .parse(req.body);
    if (data.schedules) validateSchedules(data.schedules);
    const exists = await prisma.therapist.findUnique({ where: { id: String(req.params.id) } });
    if (!exists) throw new ApiError(404, "Terapis tidak ditemukan.", "NOT_FOUND");
    const therapist = await prisma.$transaction(async (tx) => {
      await tx.therapist.update({
        where: { id: String(req.params.id) },
        data: {
          ...(data.name !== undefined ? { name: data.name } : {}),
          ...(data.phone !== undefined ? { phone: data.phone || null } : {}),
          ...(data.notes !== undefined ? { notes: data.notes || null } : {}),
          ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
        },
      });
      if (data.schedules) await replaceSchedules(tx, String(req.params.id), data.schedules);
      return tx.therapist.findUniqueOrThrow({
        where: { id: String(req.params.id) },
        include: { schedules: true, timeOffs: true },
      });
    });
    res.json({ therapist });
  }),
);

adminMasterRouter.delete(
  "/therapists/:id",
  asyncHandler(async (req, res) => {
    const exists = await prisma.therapist.findUnique({ where: { id: String(req.params.id) } });
    if (!exists) throw new ApiError(404, "Terapis tidak ditemukan.", "NOT_FOUND");
    const therapist = await prisma.therapist.update({
      where: { id: String(req.params.id) },
      data: { isActive: false },
      include: { schedules: true },
    });
    res.json({ therapist, message: "Terapis dinonaktifkan." });
  }),
);

adminMasterRouter.post(
  "/therapists/:id/time-off",
  asyncHandler(async (req, res) => {
    const data = z
      .object({
        date: z.string().refine(isValidDate),
        startMinute: z.number().int().min(0).max(1439).nullable().optional(),
        endMinute: z.number().int().min(1).max(1440).nullable().optional(),
        reason: z.string().trim().max(120).optional().or(z.literal("")),
      })
      .parse(req.body);
    if ((data.startMinute == null) !== (data.endMinute == null)) {
      throw new ApiError(400, "Isi jam mulai dan selesai, atau kosongkan keduanya untuk sehari penuh.", "INVALID_TIME_OFF");
    }
    if (data.startMinute != null && data.endMinute != null && data.endMinute <= data.startMinute) {
      throw new ApiError(400, "Jam selesai harus setelah jam mulai.", "INVALID_TIME_OFF");
    }
    const therapist = await prisma.therapist.findUnique({ where: { id: String(req.params.id) } });
    if (!therapist) throw new ApiError(404, "Terapis tidak ditemukan.", "NOT_FOUND");
    const timeOff = await prisma.therapistTimeOff.create({
      data: {
        therapistId: String(req.params.id),
        date: data.date,
        startMinute: data.startMinute ?? null,
        endMinute: data.endMinute ?? null,
        reason: data.reason || null,
      },
    });
    res.status(201).json({ timeOff });
  }),
);

adminMasterRouter.delete(
  "/time-off/:id",
  asyncHandler(async (req, res) => {
    const existing = await prisma.therapistTimeOff.findUnique({ where: { id: String(req.params.id) } });
    if (!existing) throw new ApiError(404, "Data ketidakhadiran tidak ditemukan.", "NOT_FOUND");
    await prisma.therapistTimeOff.delete({ where: { id: String(req.params.id) } });
    res.json({ ok: true });
  }),
);

adminMasterRouter.get(
  "/therapists/board",
  asyncHandler(async (req, res) => {
    const date = z.string().refine(isValidDate).parse(req.query.date ?? todayInZone());
    const day = weekdayOf(date);
    const therapists = await prisma.therapist.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      include: {
        schedules: { where: { dayOfWeek: day } },
        timeOffs: { where: { date } },
        assignments: {
          where: { reservation: { date, status: { in: ["CONFIRMED", "RESCHEDULED"] } } },
          include: {
            reservation: {
              select: {
                id: true,
                code: true,
                guestName: true,
                startMinute: true,
                endMinute: true,
                status: true,
                paymentStatus: true,
                service: { select: { name: true } },
              },
            },
          },
        },
      },
    });
    res.json({
      date,
      therapists: therapists.map((t) => ({
        id: t.id,
        name: t.name,
        schedule: t.schedules[0] ? { startMinute: t.schedules[0].startMinute, endMinute: t.schedules[0].endMinute } : null,
        timeOff: t.timeOffs[0]
          ? { reason: t.timeOffs[0].reason, startMinute: t.timeOffs[0].startMinute, endMinute: t.timeOffs[0].endMinute }
          : null,
        assignments: t.assignments
          .map((a) => a.reservation)
          .sort((a, b) => a.startMinute - b.startMinute),
      })),
    });
  }),
);

// ----------------------------- SERVICES -----------------------------
function slugify(value: string) {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);
}

async function uniqueSlug(base: string, ignoreId?: string) {
  const root = slugify(base) || "treatment";
  let candidate = root;
  let i = 2;
  while (true) {
    const found = await prisma.service.findUnique({ where: { slug: candidate }, select: { id: true } });
    if (!found || found.id === ignoreId) return candidate;
    candidate = `${root}-${i}`;
    i += 1;
  }
}

const serviceSchema = z.object({
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(500).optional().or(z.literal("")),
  descriptionEn: z.string().trim().max(500).optional().or(z.literal("")),
  price: z.number().int().min(0).max(100_000_000),
  durationMinutes: z.number().int().min(15).max(480),
  requiredTherapists: z.number().int().min(1).max(4),
  category: z.enum(["SERVICE", "PACKAGE"]),
  isActive: z.boolean().optional(),
});

adminMasterRouter.get(
  "/services",
  asyncHandler(async (_req, res) => {
    const services = await prisma.service.findMany({
      orderBy: [{ isActive: "desc" }, { category: "asc" }, { name: "asc" }],
      include: { _count: { select: { reservations: true } } },
    });
    res.json({ services });
  }),
);

adminMasterRouter.post(
  "/services",
  asyncHandler(async (req, res) => {
    const data = serviceSchema.parse(req.body);
    const service = await prisma.service.create({
      data: {
        ...data,
        description: data.description || "",
        slug: await uniqueSlug(data.name),
        isActive: data.isActive ?? true,
      },
    });
    res.status(201).json({ service });
  }),
);

adminMasterRouter.patch(
  "/services/:id",
  asyncHandler(async (req, res) => {
    const data = serviceSchema.partial().parse(req.body);
    const existing = await prisma.service.findUnique({ where: { id: String(req.params.id) } });
    if (!existing) throw new ApiError(404, "Layanan tidak ditemukan.", "NOT_FOUND");
    const service = await prisma.service.update({
      where: { id: String(req.params.id) },
      data: {
        ...data,
        ...(data.description !== undefined ? { description: data.description || "" } : {}),
        ...(data.name && data.name !== existing.name ? { slug: await uniqueSlug(data.name, existing.id) } : {}),
      },
    });
    res.json({ service });
  }),
);

adminMasterRouter.delete(
  "/services/:id",
  asyncHandler(async (req, res) => {
    const existing = await prisma.service.findUnique({
      where: { id: String(req.params.id) },
      include: { _count: { select: { reservations: true } } },
    });
    if (!existing) throw new ApiError(404, "Layanan tidak ditemukan.", "NOT_FOUND");
    const service = await prisma.service.update({
      where: { id: String(req.params.id) },
      data: { isActive: false },
    });
    res.json({
      service,
      message:
        existing._count.reservations > 0
          ? "Layanan dinonaktifkan agar riwayat reservasi tetap utuh."
          : "Layanan dinonaktifkan.",
    });
  }),
);

// ----------------------------- BEDS -----------------------------
adminMasterRouter.get(
  "/beds",
  asyncHandler(async (_req, res) => {
    const today = todayInZone();
    const now = nowMinutesInZone();
    const beds = await prisma.bed.findMany({
      orderBy: [{ name: "asc" }],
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
    });
    res.json({
      beds: beds.map((b) => ({
        id: b.id,
        name: b.name,
        area: b.area,
        status: b.reservations[0] ? "UNAVAILABLE" : "AVAILABLE",
        createdAt: b.createdAt,
        current: b.reservations[0] ?? null,
      })),
    });
  }),
);

adminMasterRouter.post(
  "/beds",
  asyncHandler(async (req, res) => {
    const data = z
      .object({
        name: z.string().trim().min(2).max(60),
        area: z.string().trim().max(60).optional().or(z.literal("")),
      })
      .parse(req.body);
    const bed = await prisma.bed.create({
      data: { name: data.name, area: data.area || "", isActive: true },
    });
    res.status(201).json({ bed });
  }),
);

adminMasterRouter.patch(
  "/beds/:id",
  asyncHandler(async (req, res) => {
    const data = z
      .object({
        name: z.string().trim().min(2).max(60).optional(),
        area: z.string().trim().max(60).nullable().optional(),
      })
      .parse(req.body);
    const existing = await prisma.bed.findUnique({ where: { id: String(req.params.id) } });
    if (!existing) throw new ApiError(404, "Bed tidak ditemukan.", "NOT_FOUND");
    const bed = await prisma.bed.update({
      where: { id: String(req.params.id) },
      data: {
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.area !== undefined ? { area: data.area || "" } : {}),
        isActive: true,
      },
    });
    res.json({ bed });
  }),
);

// ----------------------------- CUSTOMERS (CRM) -----------------------------
type CustomerAggregate = {
  key: string;
  phone: string;
  name: string;
  email: string | null;
  isMember: boolean;
  userId: string | null;
  profile: { nationality: string | null; dateOfBirth: string | null; gender: string | null; notes?: string | null } | null;
  reservationCount: number;
  completedCount: number;
  cancelledCount: number;
  totalPaid: number;
  lastVisit: string | null;
  nextVisit: string | null;
  treatments: string[];
  notesCount: number;
  recentReservations: {
    id: string;
    code: string;
    date: string;
    startMinute: number;
    status: string;
    paymentStatus: string;
    totalAmount: number;
    service: { name: string };
  }[];
};

async function buildCustomerAggregates(): Promise<CustomerAggregate[]> {
  const today = todayInZone();
  const nowMinute = nowMinutesInZone();
  const [users, reservations, noteCounts] = await Promise.all([
    prisma.user.findMany({ where: { role: "CUSTOMER" }, include: { profile: true } }),
    prisma.reservation.findMany({
      select: {
        id: true,
        code: true,
        guestName: true,
        guestPhone: true,
        guestEmail: true,
        customerId: true,
        date: true,
        startMinute: true,
        status: true,
        paymentStatus: true,
        totalAmount: true,
        service: { select: { name: true } },
        payment: { select: { amount: true, method: true, paidAt: true } },
      },
      orderBy: [{ date: "desc" }, { startMinute: "desc" }],
    }),
    prisma.customerNote.groupBy({ by: ["phone"], _count: { _all: true } }),
  ]);

  const notesByPhone = new Map(noteCounts.map((n) => [n.phone, n._count._all]));
  const map = new Map<string, CustomerAggregate>();

  for (const user of users) {
    const phone = user.phone ? normalizePhone(user.phone) : `user:${user.id}`;
    map.set(phone, {
      key: phone,
      phone: user.phone ?? "",
      name: user.name,
      email: user.email,
      isMember: true,
      userId: user.id,
      profile: user.profile
        ? {
            nationality: user.profile.nationality,
            dateOfBirth: user.profile.dateOfBirth,
            gender: user.profile.gender,
            notes: user.profile.notes,
          }
        : null,
      reservationCount: 0,
      completedCount: 0,
      cancelledCount: 0,
      totalPaid: 0,
      lastVisit: null,
      nextVisit: null,
      treatments: [],
      notesCount: notesByPhone.get(phone) ?? 0,
      recentReservations: [],
    });
  }

  const treatmentSets = new Map<string, Set<string>>();
  for (const reservation of reservations) {
    const phone = normalizePhone(reservation.guestPhone);
    const key = phone || (reservation.customerId ? `user:${reservation.customerId}` : `res:${reservation.id}`);
    let entry = map.get(key);
    if (!entry) {
      entry = {
        key,
        phone: phone || "",
        name: reservation.guestName,
        email: reservation.guestEmail,
        isMember: false,
        userId: reservation.customerId,
        profile: null,
        reservationCount: 0,
        completedCount: 0,
        cancelledCount: 0,
        totalPaid: 0,
        lastVisit: null,
        nextVisit: null,
        treatments: [],
        notesCount: notesByPhone.get(key) ?? 0,
        recentReservations: [],
      };
      map.set(key, entry);
    }
    const name = reservation.guestName?.trim();
    if (!entry.isMember && name) entry.name = name;
    if (!entry.email && reservation.guestEmail) entry.email = reservation.guestEmail;
    entry.reservationCount += 1;
    if (reservation.status === "COMPLETED") entry.completedCount += 1;
    if (["CANCELLED", "REJECTED"].includes(reservation.status)) entry.cancelledCount += 1;
    entry.totalPaid += reservation.payment?.amount ?? 0;

    const active = !["CANCELLED", "REJECTED"].includes(reservation.status);
    if (active) {
      const set = treatmentSets.get(key) ?? new Set<string>();
      set.add(reservation.service.name);
      treatmentSets.set(key, set);
    }
    const isPast = reservation.date < today || (reservation.date === today && reservation.startMinute <= nowMinute);
    if (active && isPast) {
      if (!entry.lastVisit || reservation.date > entry.lastVisit) entry.lastVisit = reservation.date;
    }
    const isUpcoming =
      reservation.date > today || (reservation.date === today && reservation.startMinute > nowMinute);
    if (active && isUpcoming && ["PENDING", "CONFIRMED", "RESCHEDULED"].includes(reservation.status)) {
      if (!entry.nextVisit || reservation.date < entry.nextVisit) entry.nextVisit = reservation.date;
    }
    if (entry.recentReservations.length < 5) {
      entry.recentReservations.push({
        id: reservation.id,
        code: reservation.code,
        date: reservation.date,
        startMinute: reservation.startMinute,
        status: reservation.status,
        paymentStatus: reservation.paymentStatus,
        totalAmount: reservation.totalAmount,
        service: reservation.service,
      });
    }
  }

  for (const [key, entry] of map) {
    entry.treatments = [...(treatmentSets.get(key) ?? new Set())];
    entry.notesCount = notesByPhone.get(key) ?? entry.notesCount;
  }

  return [...map.values()];
}

adminMasterRouter.get(
  "/customers",
  asyncHandler(async (req, res) => {
    const search = z.string().trim().optional().parse(req.query.search);
    const all = await buildCustomerAggregates();
    const needle = search?.toLowerCase();
    const digits = (search ?? "").replace(/\D/g, "");
    const customers = (needle
      ? all.filter(
          (c) =>
            c.name.toLowerCase().includes(needle) ||
            (c.email ?? "").toLowerCase().includes(needle) ||
            (digits.length > 0 && c.phone.includes(digits)),
        )
      : all
    ).sort((a, b) => {
      if (a.nextVisit && b.nextVisit) return a.nextVisit.localeCompare(b.nextVisit);
      if (a.nextVisit) return -1;
      if (b.nextVisit) return 1;
      return (b.lastVisit ?? "").localeCompare(a.lastVisit ?? "");
    });

    res.json({
      customers,
      summary: {
        total: all.length,
        members: all.filter((c) => c.isMember).length,
        guests: all.filter((c) => !c.isMember).length,
        totalPaid: all.reduce((sum, c) => sum + c.totalPaid, 0),
      },
    });
  }),
);

adminMasterRouter.get(
  "/customers/detail",
  asyncHandler(async (req, res) => {
    const phoneParam = z.string().min(1).parse(req.query.phone);
    const phone = normalizePhone(phoneParam);
    const [user, reservations, notes] = await Promise.all([
      prisma.user.findFirst({ where: { phone, role: "CUSTOMER" }, include: { profile: true } }),
      prisma.reservation.findMany({
        where: {
          OR: [{ guestPhone: phone }, ...(phone ? [{ customer: { phone } }] : [])],
        },
        include: reservationInclude,
        orderBy: [{ date: "desc" }, { startMinute: "desc" }],
      }),
      prisma.customerNote.findMany({ where: { phone }, orderBy: { createdAt: "desc" } }),
    ]);

    if (!user && reservations.length === 0) {
      throw new ApiError(404, "Pelanggan tidak ditemukan.", "NOT_FOUND");
    }

    const today = todayInZone();
    const payments = reservations
      .filter((r) => r.payment)
      .map((r) => ({
        id: r.payment!.id,
        amount: r.payment!.amount,
        method: r.payment!.method,
        paidAt: r.payment!.paidAt,
        reservation: {
          id: r.id,
          code: r.code,
          date: r.date,
          service: r.service.name,
        },
      }));
    const treatmentMap = new Map<string, { name: string; count: number; lastDate: string }>();
    for (const reservation of reservations) {
      if (["CANCELLED", "REJECTED"].includes(reservation.status)) continue;
      const current = treatmentMap.get(reservation.service.name);
      if (current) {
        current.count += 1;
        if (reservation.date > current.lastDate) current.lastDate = reservation.date;
      } else {
        treatmentMap.set(reservation.service.name, {
          name: reservation.service.name,
          count: 1,
          lastDate: reservation.date,
        });
      }
    }
    const active = reservations.filter((r) => !["CANCELLED", "REJECTED"].includes(r.status));
    const nowMinute = nowMinutesInZone();
    const upcoming = active
      .filter(
        (r) =>
          (r.date > today || (r.date === today && r.startMinute > nowMinute)) &&
          ["PENDING", "CONFIRMED", "RESCHEDULED"].includes(r.status),
      )
      .sort((a, b) => a.date.localeCompare(b.date) || a.startMinute - b.startMinute)[0];
    const latestName = reservations.find((r) => r.guestName)?.guestName ?? "";

    res.json({
      customer: {
        phone,
        name: user?.name || latestName,
        email: user?.email ?? reservations.find((r) => r.guestEmail)?.guestEmail ?? null,
        isMember: !!user,
        userId: user?.id ?? null,
        profile: user?.profile
          ? {
              nationality: user.profile.nationality,
              dateOfBirth: user.profile.dateOfBirth,
              gender: user.profile.gender,
            }
          : null,
        notes,
        reservations,
        payments,
        treatments: [...treatmentMap.values()].sort((a, b) => b.count - a.count),
        stats: {
          reservationCount: reservations.length,
          completedCount: reservations.filter((r) => r.status === "COMPLETED").length,
          cancelledCount: reservations.filter((r) => ["CANCELLED", "REJECTED"].includes(r.status)).length,
          totalPaid: payments.reduce((sum, p) => sum + p.amount, 0),
          lastVisit: active
            .filter((r) => r.date <= today)
            .sort((a, b) => b.date.localeCompare(a.date))[0]?.date ?? null,
          nextVisit: upcoming?.date ?? null,
        },
      },
    });
  }),
);

adminMasterRouter.patch(
  "/customers/:phone",
  asyncHandler(async (req, res) => {
    const phone = normalizePhone(String(req.params.phone));
    const data = z
      .object({ nationality: z.string().trim().min(2).max(80) })
      .parse(req.body);
    const user = await prisma.user.findFirst({ where: { phone, role: "CUSTOMER" } });
    if (!user) {
      throw new ApiError(
        404,
        "Pelanggan tamu tidak memiliki profil akun. Nasionalitas hanya dapat diubah untuk member.",
        "NOT_MEMBER",
      );
    }
    const profile = await prisma.customerProfile.upsert({
      where: { userId: user.id },
      create: { userId: user.id, nationality: data.nationality },
      update: { nationality: data.nationality },
    });
    res.json({ profile });
  }),
);

adminMasterRouter.post(
  "/customers/:phone/notes",
  asyncHandler(async (req, res) => {
    const phone = normalizePhone(String(req.params.phone));
    const data = z.object({ body: z.string().trim().min(2).max(500) }).parse(req.body);
    const session = currentUser(req);
    const note = await prisma.customerNote.create({
      data: { phone, body: data.body, authorName: session?.name ?? "Admin" },
    });
    res.status(201).json({ note });
  }),
);

adminMasterRouter.delete(
  "/customer-notes/:id",
  asyncHandler(async (req, res) => {
    const existing = await prisma.customerNote.findUnique({ where: { id: String(req.params.id) } });
    if (!existing) throw new ApiError(404, "Catatan tidak ditemukan.", "NOT_FOUND");
    await prisma.customerNote.delete({ where: { id: existing.id } });
    res.json({ ok: true });
  }),
);

// ----------------------------- SETTINGS -----------------------------
adminMasterRouter.get(
  "/settings",
  asyncHandler(async (_req, res) => {
    const settings = await getSettings();
    res.json({ settings });
  }),
);

adminMasterRouter.patch(
  "/settings",
  asyncHandler(async (req, res) => {
    const data = z
      .object({
        spaName: z.string().trim().min(2).max(100).optional(),
        address: z.string().trim().max(200).optional(),
        phone: z.string().trim().max(30).optional(),
        email: z.string().trim().email().max(120).optional().or(z.literal("")),
        mapsUrl: z.string().trim().max(300).optional().or(z.literal("")),
        openMinute: z.number().int().min(0).max(1439).optional(),
        closeMinute: z.number().int().min(1).max(1440).optional(),
        bufferMinutes: z.number().int().min(0).max(120).optional(),
        cancellationCutoffHours: z.number().int().min(0).max(720).nullable().optional(),
        demoMode: z.boolean().optional(),
      })
      .parse(req.body);
    const current = await getSettings();
    const open = data.openMinute ?? current.openMinute;
    const close = data.closeMinute ?? current.closeMinute;
    if (close <= open) {
      throw new ApiError(400, "Jam tutup harus setelah jam buka.", "INVALID_HOURS");
    }
    const settings = await prisma.setting.update({
      where: { id: 1 },
      data: {
        ...data,
        ...(data.email !== undefined ? { email: data.email || "" } : {}),
        ...(data.mapsUrl !== undefined ? { mapsUrl: data.mapsUrl || "" } : {}),
      },
    });
    res.json({ settings });
  }),
);

adminMasterRouter.get(
  "/operational-summary",
  asyncHandler(async (_req, res) => {
    const settings = await getSettings();
    res.json({
      openLabel: minutesToHHMM(settings.openMinute),
      closeLabel: minutesToHHMM(settings.closeMinute),
      bufferMinutes: settings.bufferMinutes,
      cancellationCutoffHours: settings.cancellationCutoffHours,
    });
  }),
);
