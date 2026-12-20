import {
  DEMO_BEDS,
  DEMO_SERVICES,
  DEMO_SETTINGS,
  DEMO_THERAPISTS,
  DEMO_USERS,
  addDaysISO,
  buildDemoReservations,
  demoPublicUser,
  todayISOInZone,
  type DemoUser,
} from "./demo-data";
import type {
  Availability,
  Bed,
  CalendarResponse,
  CustomerDetail,
  CustomerNote,
  CustomerSummary,
  NotificationItem,
  Reservation,
  Service,
  Settings,
  Therapist,
} from "./types";

export class DemoApiError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = "DemoApiError";
    this.status = status;
  }
}

type DemoDb = {
  version: number;
  users: DemoUser[];
  services: Service[];
  settings: Settings;
  therapists: Therapist[];
  beds: Bed[];
  reservations: Reservation[];
  notifications: NotificationItem[];
  notes: CustomerNote[];
};

const DB_KEY = "bps_demo_db_v1";
const SESSION_KEY = "bps_demo_session";
const SESSION_COOKIE = "bps_demo_user";
const VERSION = 1;

function nowMinutesWITA() {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Makassar",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date());
  return Number(parts.find((p) => p.type === "hour")?.value ?? 0) * 60 + Number(parts.find((p) => p.type === "minute")?.value ?? 0);
}

function seedNotifications(): NotificationItem[] {
  return [
    {
      id: "notif-1",
      recipientRole: "ADMIN",
      reservationId: "res-2",
      reservationCode: "BPS-DEMO-0002",
      type: "RESERVATION_CREATED",
      title: "Reservasi baru",
      message: "Budi Santoso mengajukan reservasi Aromatherapy Massage.",
      isRead: false,
      createdAt: `${todayISOInZone()}T07:15:00+08:00`,
    },
    {
      id: "notif-2",
      recipientRole: "CUSTOMER",
      reservationId: "res-1",
      reservationCode: "BPS-DEMO-0001",
      type: "RESERVATION_CONFIRMED",
      title: "Reservasi dikonfirmasi",
      message: "Reservasi BPS-DEMO-0001 telah dikonfirmasi. Terapis dan bed sudah ditetapkan.",
      isRead: true,
      createdAt: `${todayISOInZone()}T08:00:00+08:00`,
    },
  ];
}

function seedDb(): DemoDb {
  return {
    version: VERSION,
    users: DEMO_USERS.map((user) => ({ ...user })),
    services: DEMO_SERVICES.map((service) => ({ ...service })),
    settings: { ...DEMO_SETTINGS },
    therapists: DEMO_THERAPISTS.map((therapist) => ({ ...therapist, schedules: [...therapist.schedules], timeOffs: [] })),
    beds: DEMO_BEDS.map((bed) => ({ ...bed })),
    reservations: buildDemoReservations(),
    notifications: seedNotifications(),
    notes: [],
  };
}

function loadDb(): DemoDb {
  if (typeof window === "undefined") return seedDb();
  try {
    const raw = window.localStorage.getItem(DB_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DemoDb;
      if (parsed.version === VERSION) return parsed;
    }
  } catch {
    // localStorage dapat diblokir; data demo akan kembali ke awal.
  }
  const fresh = seedDb();
  saveDb(fresh);
  return fresh;
}

function saveDb(db: DemoDb) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(DB_KEY, JSON.stringify(db));
  } catch {
    // Abaikan kuota penuh; demo tetap berjalan selama sesi.
  }
}

function currentEmail(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(SESSION_KEY);
}

function currentUser(db: DemoDb): DemoUser | null {
  const email = currentEmail();
  if (!email) return null;
  return db.users.find((user) => user.email.toLowerCase() === email.toLowerCase()) ?? null;
}

function setSession(email: string) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(SESSION_KEY, email);
  document.cookie = `${SESSION_COOKIE}=${encodeURIComponent(email)}; path=/; max-age=604800; samesite=lax`;
}

function clearSession() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(SESSION_KEY);
  document.cookie = `${SESSION_COOKIE}=; path=/; max-age=0; samesite=lax`;
}

/** Dipakai server component untuk membaca sesi demo dari cookie. */
export function demoUserFromCookie(value: string | undefined | null): DemoUser | null {
  if (!value) return null;
  const email = decodeURIComponent(value);
  return DEMO_USERS.find((user) => user.email.toLowerCase() === email.toLowerCase()) ?? null;
}

function parseBody(options: RequestInit): Record<string, unknown> {
  if (!options.body) return {};
  try {
    return JSON.parse(String(options.body)) as Record<string, unknown>;
  } catch {
    return {};
  }
}

function serviceById(db: DemoDb, id: string) {
  return db.services.find((service) => service.id === id);
}

function bedByName(db: DemoDb, name: string) {
  return db.beds.find((bed) => bed.name === name) ?? null;
}

function enrichReservation(db: DemoDb, reservation: Reservation): Reservation {
  const service = serviceById(db, reservation.serviceId) ?? reservation.service;
  const customer = reservation.customerId ? db.users.find((user) => user.id === reservation.customerId) : null;
  return {
    ...reservation,
    service: { ...service },
    customer: customer ? { id: customer.id, name: customer.name, email: customer.email } : reservation.customer ?? null,
    therapists: (reservation.therapists ?? []).map((row) => ({
      ...row,
      therapist: {
        id: row.therapist.id,
        name: db.therapists.find((t) => t.id === row.therapist.id)?.name ?? row.therapist.name,
      },
    })),
    bed: reservation.bed ? { ...reservation.bed } : null,
  };
}

function persistReservation(db: DemoDb, reservation: Reservation) {
  const index = db.reservations.findIndex((row) => row.id === reservation.id);
  const enriched = enrichReservation(db, reservation);
  if (index >= 0) db.reservations[index] = enriched;
  else db.reservations.unshift(enriched);
  return enriched;
}

function nextCode(db: DemoDb) {
  const highest = db.reservations.reduce((max, reservation) => {
    const match = /BPS-DEMO-(\d+)/.exec(reservation.code);
    return match ? Math.max(max, Number(match[1])) : max;
  }, 0);
  return `BPS-DEMO-${String(highest + 1).padStart(4, "0")}`;
}

function createReservationRecord(
  db: DemoDb,
  input: {
    name: string;
    phone: string;
    email?: string;
    serviceId: string;
    date: string;
    startMinute: number;
    guests?: number;
    notes?: string;
    customerId?: string | null;
    status?: Reservation["status"];
  },
): Reservation {
  const service = serviceById(db, input.serviceId);
  if (!service) throw new DemoApiError("Layanan tidak ditemukan.", 404);
  const guests = Math.max(1, Math.min(20, Number(input.guests ?? 1)));
  const startMinute = Number(input.startMinute);
  const reservation: Reservation = {
    id: `res-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
    code: nextCode(db),
    customerId: input.customerId ?? null,
    guestName: input.name,
    guestPhone: input.phone,
    guestEmail: input.email ?? null,
    nationality: null,
    serviceId: service.id,
    date: input.date,
    startMinute,
    endMinute: startMinute + service.durationMinutes,
    guests,
    notes: input.notes ?? null,
    status: input.status ?? "PENDING",
    paymentStatus: "UNPAID",
    totalAmount: service.price * guests,
    requiredTherapists: service.requiredTherapists,
    rejectionReason: null,
    cancelReason: null,
    confirmedAt: null,
    createdAt: new Date().toISOString(),
    service: { ...service },
    therapists: [],
    bed: null,
    payment: null,
    customer: null,
    events: [{ id: `ev-${Date.now()}`, type: "CREATED", note: "Reservasi demo dibuat.", actorRole: "ADMIN", createdAt: new Date().toISOString() }],
    emailLogs: [],
  };
  const saved = persistReservation(db, reservation);
  db.notifications.unshift({
    id: `notif-${Date.now()}`,
    recipientRole: "ADMIN",
    reservationId: saved.id,
    reservationCode: saved.code,
    type: "RESERVATION_CREATED",
    title: "Reservasi baru",
    message: `${saved.guestName} mengajukan reservasi ${saved.service.name}.`,
    isRead: false,
    createdAt: new Date().toISOString(),
  });
  return saved;
}

export async function demoFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  await new Promise((resolve) => setTimeout(resolve, 120));
  const db = loadDb();
  const url = new URL(path, "http://demo.local");
  const method = (options.method ?? "GET").toUpperCase();
  const body = parseBody(options);
  const pathname = url.pathname;
  const user = currentUser(db);
  const needUser = () => {
    if (!user) throw new DemoApiError("Sesi demo tidak ditemukan. Silakan masuk kembali.", 401);
    return user;
  };
  const needAdmin = () => {
    const current = needUser();
    if (current.role !== "ADMIN") throw new DemoApiError("Akses admin diperlukan.", 403);
    return current;
  };

  // ---------------------------------------------------------------- Auth
  if (pathname === "/api/auth/login" && method === "POST") {
    const email = String(body.email ?? "").trim().toLowerCase();
    const password = String(body.password ?? "");
    const found = db.users.find((row) => row.email.toLowerCase() === email && row.password === password);
    if (!found) throw new DemoApiError("Email atau password salah.", 401);
    setSession(found.email);
    return { user: demoPublicUser(found) } as T;
  }

  if (pathname === "/api/auth/register" && method === "POST") {
    const email = String(body.email ?? "").trim().toLowerCase();
    if (db.users.some((row) => row.email.toLowerCase() === email)) {
      throw new DemoApiError("Email sudah digunakan.", 409);
    }
    const created: DemoUser = {
      id: `usr-${Date.now()}`,
      email,
      password: String(body.password ?? ""),
      name: String(body.name ?? "Pelanggan Demo"),
      phone: body.phone ? String(body.phone) : null,
      role: "CUSTOMER",
      profile: {
        nationality: body.nationality ? String(body.nationality) : null,
        dateOfBirth: null,
        gender: null,
      },
    };
    db.users.push(created);
    saveDb(db);
    setSession(created.email);
    return { user: demoPublicUser(created) } as T;
  }

  if (pathname === "/api/auth/me") {
    return { user: user ? demoPublicUser(user) : null } as T;
  }

  if (pathname === "/api/auth/logout") {
    clearSession();
    return { ok: true } as T;
  }

  if (pathname === "/api/auth/profile" && (method === "PATCH" || method === "POST")) {
    const current = needUser();
    current.name = body.name ? String(body.name) : current.name;
    current.phone = body.phone ? String(body.phone) : current.phone;
    current.profile = {
      nationality: body.nationality ? String(body.nationality) : current.profile?.nationality ?? null,
      dateOfBirth: body.dateOfBirth ? String(body.dateOfBirth) : current.profile?.dateOfBirth ?? null,
      gender: body.gender ? String(body.gender) : current.profile?.gender ?? null,
    };
    saveDb(db);
    return { user: demoPublicUser(current) } as T;
  }

  if (pathname === "/api/auth/change-password" && method === "POST") {
    const current = needUser();
    if (String(body.currentPassword ?? "") !== current.password) {
      throw new DemoApiError("Password saat ini tidak sesuai.", 400);
    }
    current.password = String(body.newPassword ?? current.password);
    saveDb(db);
    return { message: "Password berhasil diubah." } as T;
  }

  // -------------------------------------------------------------- Public
  if (pathname === "/api/services") {
    return { services: db.services.filter((service) => service.isActive) } as T;
  }

  if (pathname === "/api/settings") {
    return { settings: db.settings } as T;
  }

  if (pathname === "/api/availability" && method === "GET") {
    const date = url.searchParams.get("date") ?? todayISOInZone();
    const serviceId = url.searchParams.get("serviceId") ?? "";
    const service = serviceById(db, serviceId);
    if (!service) throw new DemoApiError("Layanan tidak ditemukan.", 404);
    return { date, slots: buildSlots(db, date, service) } as T;
  }

  if (pathname === "/api/therapists/availability") {
    const date = url.searchParams.get("date") ?? todayISOInZone();
    return { therapists: buildTherapistAvailability(db, date) } as T;
  }

  if (pathname === "/api/reservations" && method === "POST") {
    const service = serviceById(db, String(body.serviceId ?? ""));
    if (!service) throw new DemoApiError("Pilih layanan terlebih dahulu.", 400);
    const guestName = String(body.guestName ?? body.name ?? "").trim();
    const guestPhone = String(body.guestPhone ?? body.phone ?? "").trim();
    if (guestName.length < 2) throw new DemoApiError("Nama tamu wajib diisi.", 400);
    if (guestPhone.replace(/\D/g, "").length < 8) throw new DemoApiError("Nomor telepon tidak valid.", 400);
    const reservation = createReservationRecord(db, {
      name: guestName,
      phone: guestPhone,
      email: body.guestEmail ? String(body.guestEmail) : undefined,
      serviceId: service.id,
      date: String(body.date ?? todayISOInZone()),
      startMinute: Number(body.startMinute ?? 0),
      guests: Number(body.guests ?? 1),
      notes: body.notes ? String(body.notes) : undefined,
      customerId: user?.role === "CUSTOMER" ? user.id : null,
    });
    saveDb(db);
    return { reservation } as T;
  }

  if (pathname === "/api/my/reservations") {
    const current = needUser();
    const normalizedPhone = (current.phone ?? "").replace(/\D/g, "");
    return {
      reservations: db.reservations
        .filter(
          (reservation) =>
            reservation.customerId === current.id ||
            (!!normalizedPhone && reservation.guestPhone.replace(/\D/g, "") === normalizedPhone),
        )
        .map((reservation) => enrichReservation(db, reservation))
        .sort((a, b) => `${b.date}T${b.startMinute}`.localeCompare(`${a.date}T${a.startMinute}`)),
    } as T;
  }

  const myCancel = /^\/api\/my\/reservations\/([^/]+)\/cancel$/.exec(pathname);
  if (myCancel && method === "POST") {
    const current = needUser();
    const reservation = db.reservations.find((row) => row.id === myCancel[1]);
    if (!reservation) throw new DemoApiError("Reservasi tidak ditemukan.", 404);
    if (reservation.customerId && reservation.customerId !== current.id) {
      throw new DemoApiError("Reservasi ini bukan milik Anda.", 403);
    }
    reservation.status = "CANCELLED";
    reservation.cancelReason = String(body.reason ?? "Dibatalkan pelanggan.");
    saveDb(db);
    return { reservation: enrichReservation(db, reservation) } as T;
  }

  if (pathname === "/api/reservations/track") {
    const code = (url.searchParams.get("code") ?? "").trim().toUpperCase();
    const phone = (url.searchParams.get("phone") ?? "").replace(/\D/g, "");
    const reservation = db.reservations.find(
      (row) => row.code.toUpperCase() === code && row.guestPhone.replace(/\D/g, "") === phone,
    );
    if (!reservation) throw new DemoApiError("Reservasi tidak ditemukan. Periksa kode dan nomor telepon.", 404);
    return { reservation: enrichReservation(db, reservation) } as T;
  }

  // --------------------------------------------------------- Notifications
  if (pathname === "/api/notifications") {
    const current = needUser();
    const role = current.role === "ADMIN" ? "ADMIN" : "CUSTOMER";
    const notifications = db.notifications.filter((item) => item.recipientRole === role);
    return { notifications, unreadCount: notifications.filter((item) => !item.isRead).length } as T;
  }

  if (pathname === "/api/notifications/read-all" && method === "POST") {
    const current = needUser();
    const role = current.role === "ADMIN" ? "ADMIN" : "CUSTOMER";
    db.notifications = db.notifications.map((item) => (item.recipientRole === role ? { ...item, isRead: true } : item));
    saveDb(db);
    return { ok: true } as T;
  }

  const readOne = /^\/api\/notifications\/([^/]+)\/read$/.exec(pathname);
  if (readOne && method === "POST") {
    const item = db.notifications.find((row) => row.id === readOne[1]);
    if (item) item.isRead = true;
    saveDb(db);
    return { ok: true } as T;
  }

  // --------------------------------------------------------------- Admin
  if (pathname === "/api/admin/dashboard") {
    needAdmin();
    return buildDashboard(db) as T;
  }

  if (pathname === "/api/admin/reservations" && method === "GET") {
    needAdmin();
    return buildReservationList(db, url) as T;
  }

  if (pathname === "/api/admin/reservations" && method === "POST") {
    needAdmin();
    const reservation = createReservationRecord(db, {
      name: String(body.name ?? ""),
      phone: String(body.phone ?? ""),
      email: body.email ? String(body.email) : undefined,
      serviceId: String(body.serviceId ?? ""),
      date: String(body.date ?? todayISOInZone()),
      startMinute: Number(body.startMinute ?? 0),
      guests: Number(body.guests ?? 1),
      notes: body.notes ? String(body.notes) : undefined,
      status: body.confirmNow ? "CONFIRMED" : "PENDING",
    });
    saveDb(db);
    return { reservation } as T;
  }

  const adminReservation = /^\/api\/admin\/reservations\/([^/]+)(?:\/([^/]+))?$/.exec(pathname);
  if (adminReservation) {
    needAdmin();
    const reservation = db.reservations.find((row) => row.id === adminReservation[1]);
    if (!reservation) throw new DemoApiError("Reservasi tidak ditemukan.", 404);
    const action = adminReservation[2] ?? "";

    if (!action && method === "GET") {
      return { reservation: enrichReservation(db, reservation) } as T;
    }
    if (!action && method === "DELETE") {
      db.reservations = db.reservations.filter((row) => row.id !== reservation.id);
      saveDb(db);
      return { ok: true } as T;
    }

    if (action === "therapists") {
      reservation.bed = db.beds.find((bed) => bed.id === body.bedId) ?? reservation.bed;
      reservation.therapists = (Array.isArray(body.therapistIds) ? body.therapistIds : []).map((id, index) => {
        const therapist = db.therapists.find((row) => row.id === id);
        return { id: `rt-${Date.now()}-${index}`, therapist: { id: String(id), name: therapist?.name ?? "Terapis" } };
      });
    } else if (action === "confirm") {
      reservation.status = "CONFIRMED";
      reservation.confirmedAt = new Date().toISOString();
      if (body.bedId) reservation.bed = db.beds.find((bed) => bed.id === body.bedId) ?? reservation.bed;
      if (Array.isArray(body.therapistIds)) {
        reservation.therapists = body.therapistIds.map((id, index) => {
          const therapist = db.therapists.find((row) => row.id === id);
          return { id: `rt-${Date.now()}-${index}`, therapist: { id: String(id), name: therapist?.name ?? "Terapis" } };
        });
      }
    } else if (action === "reject") {
      reservation.status = "REJECTED";
      reservation.rejectionReason = String(body.reason ?? "Ditolak admin.");
    } else if (action === "reschedule") {
      const service = serviceById(db, reservation.serviceId) ?? reservation.service;
      reservation.date = String(body.date ?? reservation.date);
      reservation.startMinute = Number(body.startMinute ?? reservation.startMinute);
      reservation.endMinute = reservation.startMinute + service.durationMinutes;
      reservation.status = "RESCHEDULED";
    } else if (action === "service") {
      const service = serviceById(db, String(body.serviceId ?? ""));
      if (!service) throw new DemoApiError("Layanan tidak ditemukan.", 404);
      reservation.serviceId = service.id;
      reservation.service = { ...service };
      reservation.endMinute = reservation.startMinute + service.durationMinutes;
      reservation.requiredTherapists = service.requiredTherapists;
      reservation.totalAmount = service.price * reservation.guests;
    } else if (action === "payment" && method === "POST") {
      reservation.paymentStatus = "PAID";
      reservation.payment = {
        id: `pay-${Date.now()}`,
        amount: Number(body.amount ?? reservation.totalAmount),
        method: (body.method as "CASH" | "DEBIT" | "CREDIT") ?? "CASH",
        paidAt: String(body.paidAt ?? new Date().toISOString()),
      };
    } else if (action === "payment" && method === "DELETE") {
      reservation.paymentStatus = "UNPAID";
      reservation.payment = null;
    } else if (action === "complete") {
      reservation.status = "COMPLETED";
    } else if (action === "cancel") {
      reservation.status = "CANCELLED";
      reservation.cancelReason = String(body.reason ?? "Dibatalkan admin.");
    }

    saveDb(db);
    return { reservation: enrichReservation(db, reservation) } as T;
  }

  if (pathname === "/api/admin/availability") {
    needAdmin();
    const date = url.searchParams.get("date") ?? todayISOInZone();
    const startMinute = Number(url.searchParams.get("startMinute") ?? 0);
    const endMinute = Number(url.searchParams.get("endMinute") ?? startMinute + 60);
    const excludeId = url.searchParams.get("excludeReservationId");
    const conflicting = db.reservations.filter(
      (row) =>
        row.id !== excludeId &&
        row.date === date &&
        !["REJECTED", "CANCELLED"].includes(row.status) &&
        row.startMinute < endMinute &&
        row.endMinute > startMinute,
    );
    return {
      therapists: db.therapists
        .filter((row) => row.isActive)
        .map((row) => {
          const busy = conflicting.some((reservation) => reservation.therapists.some((t) => t.therapist.id === row.id));
          return { id: row.id, name: row.name, available: !busy, reason: busy ? "Sudah ada jadwal" : null };
        }),
      beds: db.beds
        .filter((row) => row.isActive !== false)
        .map((row) => {
          const busy = conflicting.some((reservation) => reservation.bed?.id === row.id);
          return { id: row.id, name: row.name, area: row.area, available: !busy, reason: busy ? "Sudah terpakai" : null };
        }),
      settings: {
        openMinute: db.settings.openMinute,
        closeMinute: db.settings.closeMinute,
        bufferMinutes: db.settings.bufferMinutes,
      },
    } as T;
  }

  if (pathname === "/api/admin/calendar") {
    needAdmin();
    const from = url.searchParams.get("from") ?? todayISOInZone();
    const to = url.searchParams.get("to") ?? from;
    const includeCancelled = url.searchParams.get("includeCancelled") === "true";
    const reservations = db.reservations
      .filter((row) => row.date >= from && row.date <= to)
      .filter((row) => includeCancelled || !["REJECTED", "CANCELLED"].includes(row.status))
      .map((row) => enrichReservation(db, row));
    const data: CalendarResponse = {
      from,
      to,
      reservations,
      therapists: db.therapists.map((row) => ({
        id: row.id,
        name: row.name,
        schedules: row.schedules,
        timeOffs: row.timeOffs ?? [],
      })),
      beds: db.beds,
      settings: {
        openMinute: db.settings.openMinute,
        closeMinute: db.settings.closeMinute,
        bufferMinutes: db.settings.bufferMinutes,
        demoMode: db.settings.demoMode,
      },
    };
    return data as T;
  }

  if (pathname === "/api/admin/services" && method === "GET") {
    needAdmin();
    return { services: db.services } as T;
  }

  if (pathname === "/api/admin/services" && method === "POST") {
    needAdmin();
    const service: Service = {
      id: `svc-${Date.now()}`,
      name: String(body.name ?? "Layanan Baru"),
      slug: String(body.name ?? "layanan-baru").toLowerCase().replace(/[^\w\s-]/g, "").replace(/[\s_]+/g, "-"),
      description: String(body.description ?? ""),
      descriptionEn: String(body.descriptionEn ?? ""),
      price: Number(body.price ?? 0),
      durationMinutes: Number(body.durationMinutes ?? 60),
      requiredTherapists: Number(body.requiredTherapists ?? 1),
      category: body.category === "PACKAGE" ? "PACKAGE" : "SERVICE",
      isActive: true,
      _count: { reservations: 0 },
    };
    db.services.push(service);
    saveDb(db);
    return { service } as T;
  }

  const adminService = /^\/api\/admin\/services\/([^/]+)$/.exec(pathname);
  if (adminService) {
    needAdmin();
    const service = db.services.find((row) => row.id === adminService[1]);
    if (!service) throw new DemoApiError("Layanan tidak ditemukan.", 404);
    if (method === "PATCH") {
      service.name = body.name ? String(body.name) : service.name;
      service.description = body.description ? String(body.description) : service.description;
      service.descriptionEn = body.descriptionEn ? String(body.descriptionEn) : service.descriptionEn;
      service.price = body.price != null ? Number(body.price) : service.price;
      service.durationMinutes = body.durationMinutes != null ? Number(body.durationMinutes) : service.durationMinutes;
      service.requiredTherapists = body.requiredTherapists != null ? Number(body.requiredTherapists) : service.requiredTherapists;
      service.category = body.category === "PACKAGE" ? "PACKAGE" : body.category === "SERVICE" ? "SERVICE" : service.category;
      service.isActive = body.isActive != null ? Boolean(body.isActive) : service.isActive;
    } else if (method === "DELETE") {
      service.isActive = false;
    }
    saveDb(db);
    return { service, message: "Layanan diperbarui." } as T;
  }

  if (pathname === "/api/admin/settings") {
    needAdmin();
    if (method === "GET") return { settings: db.settings } as T;
    db.settings = { ...db.settings, ...(body as Partial<Settings>) };
    saveDb(db);
    return { settings: db.settings } as T;
  }

  if (pathname === "/api/admin/beds") {
    needAdmin();
    if (method === "POST") {
      const bed: Bed = {
        id: `bed-${Date.now()}`,
        name: String(body.name ?? "Bed Baru"),
        area: String(body.area ?? "Garden"),
        isActive: body.isActive !== false,
      };
      db.beds.push(bed);
      saveDb(db);
      return { bed } as T;
    }
    return { beds: db.beds.map((bed) => enrichBed(db, bed)) } as T;
  }

  const adminBed = /^\/api\/admin\/beds\/([^/]+)$/.exec(pathname);
  if (adminBed) {
    needAdmin();
    const bed = db.beds.find((row) => row.id === adminBed[1]);
    if (!bed) throw new DemoApiError("Bed tidak ditemukan.", 404);
    bed.name = body.name ? String(body.name) : bed.name;
    bed.area = body.area ? String(body.area) : bed.area;
    bed.isActive = body.isActive != null ? Boolean(body.isActive) : bed.isActive;
    saveDb(db);
    return { bed: enrichBed(db, bed) } as T;
  }

  if (pathname === "/api/admin/therapists" && method === "GET") {
    needAdmin();
    const today = todayISOInZone();
    const therapists = db.therapists.map((therapist) => ({
      ...therapist,
      assignments: db.reservations
        .filter(
          (row) =>
            row.date === today &&
            ["CONFIRMED", "RESCHEDULED"].includes(row.status) &&
            row.therapists.some((t) => t.therapist.id === therapist.id),
        )
        .map((row) => ({
          reservation: {
            id: row.id,
            code: row.code,
            service: row.service,
            startMinute: row.startMinute,
            endMinute: row.endMinute,
            status: row.status,
            paymentStatus: row.paymentStatus,
          },
        })),
    }));
    return { therapists } as T;
  }

  if (pathname === "/api/admin/therapists" && method === "POST") {
    needAdmin();
    const therapist: Therapist = {
      id: `th-${Date.now()}`,
      name: String(body.name ?? "Terapis Baru"),
      phone: body.phone ? String(body.phone) : null,
      notes: body.notes ? String(body.notes) : null,
      isActive: body.isActive !== false,
      schedules: Array.isArray(body.schedules) ? (body.schedules as Therapist["schedules"]) : [],
      timeOffs: [],
    };
    db.therapists.push(therapist);
    saveDb(db);
    return { therapist } as T;
  }

  if (pathname === "/api/admin/therapists/board") {
    needAdmin();
    const date = url.searchParams.get("date") ?? todayISOInZone();
    return { date, therapists: buildTherapistBoard(db, date) } as T;
  }

  const therapistTimeOff = /^\/api\/admin\/therapists\/([^/]+)\/time-off$/.exec(pathname);
  if (therapistTimeOff && method === "POST") {
    needAdmin();
    const therapist = db.therapists.find((row) => row.id === therapistTimeOff[1]);
    if (!therapist) throw new DemoApiError("Terapis tidak ditemukan.", 404);
    therapist.timeOffs = [
      ...(therapist.timeOffs ?? []),
      {
        id: `to-${Date.now()}`,
        date: String(body.date ?? todayISOInZone()),
        startMinute: body.startMinute != null ? Number(body.startMinute) : null,
        endMinute: body.endMinute != null ? Number(body.endMinute) : null,
        reason: body.reason ? String(body.reason) : null,
      },
    ];
    saveDb(db);
    return { therapist } as T;
  }

  const adminTherapist = /^\/api\/admin\/therapists\/([^/]+)$/.exec(pathname);
  if (adminTherapist) {
    needAdmin();
    const therapist = db.therapists.find((row) => row.id === adminTherapist[1]);
    if (!therapist) throw new DemoApiError("Terapis tidak ditemukan.", 404);
    if (method === "DELETE") {
      therapist.isActive = false;
    } else {
      therapist.name = body.name ? String(body.name) : therapist.name;
      therapist.phone = body.phone != null ? String(body.phone) : therapist.phone;
      therapist.notes = body.notes != null ? String(body.notes) : therapist.notes;
      therapist.isActive = body.isActive != null ? Boolean(body.isActive) : therapist.isActive;
      if (Array.isArray(body.schedules)) therapist.schedules = body.schedules as Therapist["schedules"];
    }
    saveDb(db);
    return { therapist } as T;
  }

  if (pathname === "/api/admin/customers" && method === "GET") {
    needAdmin();
    return buildCustomers(db, url.searchParams.get("search") ?? "") as T;
  }

  if (pathname === "/api/admin/customers/detail") {
    needAdmin();
    const phone = url.searchParams.get("phone") ?? "";
    const detail = buildCustomerDetail(db, phone);
    if (!detail) throw new DemoApiError("Pelanggan tidak ditemukan.", 404);
    return { customer: detail } as T;
  }

  const customerNotes = /^\/api\/admin\/customers\/([^/]+)\/notes$/.exec(pathname);
  if (customerNotes && method === "POST") {
    needAdmin();
    const note: CustomerNote = {
      id: `note-${Date.now()}`,
      phone: decodeURIComponent(customerNotes[1]),
      body: String(body.body ?? ""),
      authorName: "Admin Demo",
      createdAt: new Date().toISOString(),
    };
    db.notes.unshift(note);
    saveDb(db);
    return { note } as T;
  }

  const customerPatch = /^\/api\/admin\/customers\/([^/]+)$/.exec(pathname);
  if (customerPatch && method === "PATCH") {
    needAdmin();
    const phone = decodeURIComponent(customerPatch[1]);
    const customerUser = db.users.find((row) => (row.phone ?? "").replace(/\D/g, "") === phone.replace(/\D/g, ""));
    if (customerUser) {
      customerUser.profile = {
        nationality: body.nationality ? String(body.nationality) : customerUser.profile?.nationality ?? null,
        dateOfBirth: customerUser.profile?.dateOfBirth ?? null,
        gender: customerUser.profile?.gender ?? null,
      };
      saveDb(db);
    }
    return { ok: true } as T;
  }

  const noteDelete = /^\/api\/admin\/customer-notes\/([^/]+)$/.exec(pathname);
  if (noteDelete && method === "DELETE") {
    needAdmin();
    db.notes = db.notes.filter((note) => note.id !== noteDelete[1]);
    saveDb(db);
    return { ok: true } as T;
  }

  if (pathname === "/api/admin/reports") {
    needAdmin();
    return buildReport(db, url) as T;
  }

  throw new DemoApiError(`Endpoint demo belum tersedia: ${method} ${pathname}`, 404);
}

/* ------------------------------------------------------------------ Helpers */

function buildSlots(db: DemoDb, date: string, service: Service) {
  const slots: { startMinute: number; available: boolean }[] = [];
  const today = todayISOInZone();
  const now = nowMinutesWITA();
  for (let minute = db.settings.openMinute; minute + service.durationMinutes <= db.settings.closeMinute; minute += 30) {
    const conflict = db.reservations.some(
      (row) =>
        row.date === date &&
        !["REJECTED", "CANCELLED"].includes(row.status) &&
        row.startMinute < minute + service.durationMinutes &&
        row.endMinute > minute,
    );
    const bedFree = db.beds.some((bed) => {
      if (bed.isActive === false) return false;
      return !db.reservations.some(
        (row) =>
          row.date === date &&
          row.bed?.id === bed.id &&
          !["REJECTED", "CANCELLED"].includes(row.status) &&
          row.startMinute < minute + service.durationMinutes &&
          row.endMinute > minute,
      );
    });
    const past = date === today && minute <= now;
    slots.push({ startMinute: minute, available: !conflict && bedFree && !past });
  }
  return slots;
}

function buildTherapistAvailability(db: DemoDb, date: string) {
  const [, , day] = date.split("-").map(Number);
  const dayOfWeek = new Date(Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, day)).getUTCDay();
  return db.therapists
    .filter((therapist) => therapist.isActive)
    .map((therapist) => {
      const schedule = therapist.schedules.find((slot) => slot.dayOfWeek === dayOfWeek) ?? null;
      const timeOff = (therapist.timeOffs ?? []).find((slot) => slot.date === date) ?? null;
      const booked = db.reservations
        .filter(
          (row) =>
            row.date === date &&
            !["REJECTED", "CANCELLED"].includes(row.status) &&
            row.therapists.some((t) => t.therapist.id === therapist.id),
        )
        .map((row) => ({ startMinute: row.startMinute, endMinute: row.endMinute }));
      const availableRanges: { startMinute: number; endMinute: number }[] = [];
      if (schedule && !timeOff) {
        let cursor = schedule.startMinute;
        for (const busy of [...booked].sort((a, b) => a.startMinute - b.startMinute)) {
          if (busy.startMinute > cursor) availableRanges.push({ startMinute: cursor, endMinute: Math.min(busy.startMinute, schedule.endMinute) });
          cursor = Math.max(cursor, busy.endMinute);
        }
        if (cursor < schedule.endMinute) availableRanges.push({ startMinute: cursor, endMinute: schedule.endMinute });
      }
      return { id: therapist.id, name: therapist.name, schedule, timeOff, booked, availableRanges };
    });
}

function enrichBed(db: DemoDb, bed: Bed): Bed {
  const today = todayISOInZone();
  const now = nowMinutesWITA();
  const current =
    db.reservations.find(
      (row) =>
        row.bed?.id === bed.id &&
        row.date === today &&
        !["REJECTED", "CANCELLED"].includes(row.status) &&
        row.startMinute <= now &&
        row.endMinute + db.settings.bufferMinutes > now,
    ) ?? null;
  return {
    ...bed,
    status: current ? "UNAVAILABLE" : "AVAILABLE",
    current: current
      ? { id: current.id, code: current.code, guestName: current.guestName, startMinute: current.startMinute, endMinute: current.endMinute, service: { name: current.service.name } }
      : null,
  };
}

function buildDashboard(db: DemoDb) {
  const today = todayISOInZone();
  const now = nowMinutesWITA();
  const reservations = db.reservations.map((row) => enrichReservation(db, row));
  const todayRows = reservations.filter((row) => row.date === today);
  const active = (row: Reservation) => !["REJECTED", "CANCELLED"].includes(row.status);
  const pending = reservations.filter((row) => row.status === "PENDING");
  const paymentPending = reservations.filter((row) => active(row) && row.paymentStatus === "UNPAID" && ["CONFIRMED", "RESCHEDULED", "COMPLETED"].includes(row.status));
  const paid = reservations.filter((row) => row.paymentStatus === "PAID");
  const complete = reservations.filter((row) => row.status === "COMPLETED");
  const paymentsToday = paid.filter((row) => (row.payment?.paidAt ?? "").slice(0, 10) === today);
  const month = today.slice(0, 7);
  const paymentsMonth = paid.filter((row) => (row.payment?.paidAt ?? "").slice(0, 7) === month);
  const week = Array.from({ length: 7 }, (_, index) => {
    const date = addDaysISO(today, index - 3);
    const rows = reservations.filter((row) => row.date === date);
    return { date, count: rows.length, completed: rows.filter((row) => row.status === "COMPLETED").length, pending: rows.filter((row) => row.status === "PENDING").length };
  });
  const beds = db.beds.map((bed) => enrichBed(db, bed));

  return {
    today,
    nowMinute: now,
    settings: { openMinute: db.settings.openMinute, closeMinute: db.settings.closeMinute, bufferMinutes: db.settings.bufferMinutes, demoMode: db.settings.demoMode },
    counts: {
      today: todayRows.length,
      requestReceived: pending.length,
      paymentPending: paymentPending.length,
      paid: paid.length,
      serviceComplete: complete.length,
      pendingTotal: pending.length,
      paymentPendingTotal: paymentPending.length,
    },
    beds: beds.map((bed) => ({ id: bed.id, name: bed.name, area: bed.area, current: bed.current ?? null })),
    bedUsage: { used: beds.filter((bed) => bed.current).length, total: beds.length, free: beds.filter((bed) => !bed.current).length },
    therapists: db.therapists.map((therapist) => {
      const assignments = todayRows
        .filter((row) => row.therapists.some((t) => t.therapist.id === therapist.id))
        .map((row) => ({ id: row.id, code: row.code, guestName: row.guestName, startMinute: row.startMinute, endMinute: row.endMinute, status: row.status, paymentStatus: row.paymentStatus, service: { name: row.service.name } }));
      return {
        id: therapist.id,
        name: therapist.name,
        schedule: therapist.schedules[0] ?? null,
        timeOff: (therapist.timeOffs ?? []).find((slot) => slot.date === today)?.reason ?? null,
        assignments,
      };
    }),
    payments: {
      today: paymentsToday.reduce((sum, row) => sum + (row.payment?.amount ?? 0), 0),
      month: paymentsMonth.reduce((sum, row) => sum + (row.payment?.amount ?? 0), 0),
      estimateToday: todayRows.filter(active).reduce((sum, row) => sum + row.totalAmount, 0),
      estimateMonth: reservations.filter((row) => row.date.slice(0, 7) === month && active(row)).reduce((sum, row) => sum + row.totalAmount, 0),
    },
    week,
    todayReservations: todayRows,
    actionRequired: {
      pendingReservations: pending,
      pendingPayments: paymentPending,
      paymentPendingTotal: paymentPending.length,
      paymentPendingValue: paymentPending.reduce((sum, row) => sum + row.totalAmount, 0),
    },
  };
}

function buildReservationList(db: DemoDb, url: URL) {
  const search = (url.searchParams.get("search") ?? "").toLowerCase();
  const date = url.searchParams.get("date") ?? "";
  const status = url.searchParams.get("status") ?? "ALL";
  const paymentStatus = url.searchParams.get("paymentStatus") ?? "ALL";
  const page = Math.max(1, Number(url.searchParams.get("page") ?? 1));
  const perPage = Math.max(1, Number(url.searchParams.get("perPage") ?? 20));
  let rows = db.reservations.map((row) => enrichReservation(db, row));
  rows = rows.filter((row) => {
    if (date && row.date !== date) return false;
    if (paymentStatus !== "ALL" && row.paymentStatus !== paymentStatus) return false;
    if (status !== "ALL") {
      const matches =
        status === "REQUEST_RECEIVED" ? row.status === "PENDING"
        : status === "PAYMENT_PENDING" ? ["CONFIRMED", "RESCHEDULED", "COMPLETED"].includes(row.status) && row.paymentStatus === "UNPAID"
        : status === "PAID" ? row.paymentStatus === "PAID"
        : status === "SERVICE_COMPLETE" ? row.status === "COMPLETED"
        : row.status === status;
      if (!matches) return false;
    }
    if (search) {
      const haystack = `${row.code} ${row.guestName} ${row.guestPhone} ${row.service.name}`.toLowerCase();
      if (!haystack.includes(search)) return false;
    }
    return true;
  });
  rows.sort((a, b) => `${b.date}T${String(b.startMinute).padStart(4, "0")}`.localeCompare(`${a.date}T${String(a.startMinute).padStart(4, "0")}`));
  const counts: Record<string, number> = {
    ALL: rows.length,
    PENDING: rows.filter((row) => row.status === "PENDING").length,
    CONFIRMED: rows.filter((row) => row.status === "CONFIRMED").length,
    RESCHEDULED: rows.filter((row) => row.status === "RESCHEDULED").length,
    COMPLETED: rows.filter((row) => row.status === "COMPLETED").length,
    REJECTED: rows.filter((row) => row.status === "REJECTED").length,
    CANCELLED: rows.filter((row) => row.status === "CANCELLED").length,
  };
  const workflowCounts: Record<string, number> = {
    REQUEST_RECEIVED: rows.filter((row) => row.status === "PENDING").length,
    PAYMENT_PENDING: rows.filter((row) => row.paymentStatus === "UNPAID" && ["CONFIRMED", "RESCHEDULED", "COMPLETED"].includes(row.status)).length,
    PAID: rows.filter((row) => row.paymentStatus === "PAID").length,
    SERVICE_COMPLETE: rows.filter((row) => row.status === "COMPLETED").length,
    REJECTED: rows.filter((row) => row.status === "REJECTED").length,
    CANCELLED: rows.filter((row) => row.status === "CANCELLED").length,
  };
  const total = rows.length;
  const pages = Math.max(1, Math.ceil(total / perPage));
  const start = (page - 1) * perPage;
  return {
    reservations: rows.slice(start, start + perPage),
    pagination: { page, perPage, total, pages },
    counts,
    workflowCounts,
  };
}

function buildTherapistBoard(db: DemoDb, date: string) {
  const rows = db.reservations.filter((row) => row.date === date && !["REJECTED", "CANCELLED"].includes(row.status));
  return db.therapists.map((therapist) => ({
    id: therapist.id,
    name: therapist.name,
    schedule: therapist.schedules[0] ?? null,
    timeOff: (therapist.timeOffs ?? []).find((slot) => slot.date === date) ?? null,
    assignments: rows
      .filter((row) => row.therapists.some((t) => t.therapist.id === therapist.id))
      .map((row) => ({ id: row.id, code: row.code, guestName: row.guestName, startMinute: row.startMinute, endMinute: row.endMinute, status: row.status, paymentStatus: row.paymentStatus, service: { name: row.service.name } })),
  }));
}

function buildCustomers(db: DemoDb, search: string) {
  const rows = db.reservations.map((row) => enrichReservation(db, row));
  const byPhone = new Map<string, Reservation[]>();
  for (const row of rows) {
    const key = row.guestPhone.replace(/\D/g, "");
    byPhone.set(key, [...(byPhone.get(key) ?? []), row]);
  }
  const customers: CustomerSummary[] = [];
  for (const [phone, reservations] of byPhone) {
    const sorted = [...reservations].sort((a, b) => b.date.localeCompare(a.date));
    const userRow = db.users.find((user) => (user.phone ?? "").replace(/\D/g, "") === phone);
    const name = userRow?.name ?? sorted[0].guestName;
    if (search && !`${name} ${phone} ${userRow?.email ?? ""}`.toLowerCase().includes(search.toLowerCase())) continue;
    customers.push({
      key: phone,
      phone,
      name,
      email: userRow?.email ?? sorted[0].guestEmail ?? null,
      isMember: !!userRow,
      userId: userRow?.id ?? null,
      profile: userRow?.profile ?? null,
      reservationCount: reservations.length,
      completedCount: reservations.filter((row) => row.status === "COMPLETED").length,
      cancelledCount: reservations.filter((row) => ["CANCELLED", "REJECTED"].includes(row.status)).length,
      totalPaid: reservations.reduce((sum, row) => sum + (row.payment?.amount ?? 0), 0),
      lastVisit: sorted.find((row) => row.date <= todayISOInZone())?.date ?? null,
      nextVisit: [...sorted].reverse().find((row) => row.date >= todayISOInZone())?.date ?? null,
      treatments: [...new Set(reservations.map((row) => row.service.name))],
      notesCount: db.notes.filter((note) => note.phone.replace(/\D/g, "") === phone).length,
      recentReservations: sorted.slice(0, 4).map((row) => ({
        id: row.id,
        code: row.code,
        date: row.date,
        startMinute: row.startMinute,
        status: row.status,
        paymentStatus: row.paymentStatus,
        totalAmount: row.totalAmount,
        service: { name: row.service.name },
      })),
    });
  }
  customers.sort((a, b) => a.name.localeCompare(b.name));
  const summary = {
    total: customers.length,
    members: customers.filter((row) => row.isMember).length,
    guests: customers.filter((row) => !row.isMember).length,
    totalPaid: customers.reduce((sum, row) => sum + row.totalPaid, 0),
  };
  return { customers, summary };
}

function buildCustomerDetail(db: DemoDb, phone: string): CustomerDetail | null {
  const normalized = phone.replace(/\D/g, "");
  const reservations = db.reservations
    .filter((row) => row.guestPhone.replace(/\D/g, "") === normalized)
    .map((row) => enrichReservation(db, row))
    .sort((a, b) => b.date.localeCompare(a.date));
  if (!reservations.length) return null;
  const userRow = db.users.find((user) => (user.phone ?? "").replace(/\D/g, "") === normalized);
  const notes = db.notes.filter((note) => note.phone.replace(/\D/g, "") === normalized);
  const payments = reservations
    .filter((row) => row.payment)
    .map((row) => ({
      id: row.payment!.id,
      amount: row.payment!.amount,
      method: row.payment!.method,
      paidAt: row.payment!.paidAt,
      reservation: { id: row.id, code: row.code, date: row.date, service: row.service.name },
    }));
  const treatmentsMap = new Map<string, { name: string; count: number; lastDate: string }>();
  for (const row of reservations) {
    const current = treatmentsMap.get(row.service.name);
    treatmentsMap.set(row.service.name, {
      name: row.service.name,
      count: (current?.count ?? 0) + 1,
      lastDate: current && current.lastDate > row.date ? current.lastDate : row.date,
    });
  }
  return {
    phone: normalized,
    name: userRow?.name ?? reservations[0].guestName,
    email: userRow?.email ?? reservations[0].guestEmail ?? null,
    isMember: !!userRow,
    userId: userRow?.id ?? null,
    profile: userRow?.profile ?? null,
    notes,
    reservations,
    payments,
    treatments: [...treatmentsMap.values()],
    stats: {
      reservationCount: reservations.length,
      completedCount: reservations.filter((row) => row.status === "COMPLETED").length,
      cancelledCount: reservations.filter((row) => ["CANCELLED", "REJECTED"].includes(row.status)).length,
      totalPaid: payments.reduce((sum, row) => sum + row.amount, 0),
      lastVisit: reservations.find((row) => row.date <= todayISOInZone())?.date ?? null,
      nextVisit: [...reservations].reverse().find((row) => row.date >= todayISOInZone())?.date ?? null,
    },
  };
}

function buildReport(db: DemoDb, url: URL) {
  const today = todayISOInZone();
  const scope = url.searchParams.get("scope") ?? "filtered";
  const date = url.searchParams.get("date");
  const month = url.searchParams.get("month");
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");
  const paymentStatus = url.searchParams.get("paymentStatus") ?? "ALL";
  const status = url.searchParams.get("status") ?? "ALL";
  const monthLastDay = (value: string) => {
    const [y, m] = value.split("-").map(Number);
    const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return `${value}-${String(last).padStart(2, "0")}`;
  };
  let rangeFrom = from ?? date ?? (month ? `${month}-01` : `${today.slice(0, 7)}-01`);
  let rangeTo = to ?? date ?? (month ? monthLastDay(month) : today);
  if (scope === "all") {
    rangeFrom = "2000-01-01";
    rangeTo = "2100-12-31";
  }
  let rows = db.reservations.map((row) => enrichReservation(db, row)).filter((row) => row.date >= rangeFrom && row.date <= rangeTo);
  if (paymentStatus !== "ALL") rows = rows.filter((row) => row.paymentStatus === paymentStatus);
  if (status !== "ALL") {
    const mappedStatus =
      status === "SERVICE_COMPLETE" ? "COMPLETED"
      : status === "REQUEST_RECEIVED" ? "PENDING"
      : status;
    if (mappedStatus === "PAYMENT_PENDING") rows = rows.filter((row) => ["CONFIRMED", "RESCHEDULED"].includes(row.status) && row.paymentStatus === "UNPAID");
    else if (mappedStatus === "PAID" && !["PENDING", "CONFIRMED", "RESCHEDULED", "COMPLETED", "REJECTED", "CANCELLED"].includes(status)) rows = rows.filter((row) => row.paymentStatus === "PAID");
    else rows = rows.filter((row) => row.status === mappedStatus);
  }
  const active = rows.filter((row) => !["REJECTED", "CANCELLED"].includes(row.status));
  const paid = rows.filter((row) => row.paymentStatus === "PAID");
  const byStatus: Record<string, number> = {};
  const byWorkflow: Record<string, number> = {};
  for (const row of rows) {
    byStatus[row.status] = (byStatus[row.status] ?? 0) + 1;
    const key =
      row.status === "PENDING" ? "REQUEST_RECEIVED"
      : row.status === "COMPLETED" ? "SERVICE_COMPLETE"
      : row.status === "REJECTED" ? "REJECTED"
      : row.status === "CANCELLED" ? "CANCELLED"
      : row.paymentStatus === "PAID" ? "PAID" : "PAYMENT_PENDING";
    byWorkflow[key] = (byWorkflow[key] ?? 0) + 1;
  }
  const serviceMap = new Map<string, { name: string; category: string; count: number; value: number }>();
  for (const row of rows) {
    const current = serviceMap.get(row.service.name);
    serviceMap.set(row.service.name, {
      name: row.service.name,
      category: row.service.category,
      count: (current?.count ?? 0) + 1,
      value: (current?.value ?? 0) + row.totalAmount,
    });
  }
  const nationalityMap = new Map<string, number>();
  for (const row of rows) {
    if (!row.nationality) continue;
    nationalityMap.set(row.nationality, (nationalityMap.get(row.nationality) ?? 0) + 1);
  }
  const dailyMap = new Map<string, { reservations: number; revenue: number }>();
  for (const row of rows) {
    const current = dailyMap.get(row.date) ?? { reservations: 0, revenue: 0 };
    dailyMap.set(row.date, { reservations: current.reservations + 1, revenue: current.revenue + (row.payment?.amount ?? 0) });
  }
  const transactions = paid
    .filter((row) => row.payment)
    .map((row) => ({
      id: row.payment!.id,
      amount: row.payment!.amount,
      method: row.payment!.method,
      paidAt: row.payment!.paidAt,
      recordedBy: "Admin Demo",
      reservation: { code: row.code, guestName: row.guestName, date: row.date, service: { name: row.service.name } },
    }));
  return {
    range: { from: rangeFrom, to: rangeTo },
    filters: { date: date ?? "", month: month ?? "", from: from ?? "", to: to ?? "", paymentStatus, status },
    summary: {
      totalReservations: rows.length,
      activeReservations: active.length,
      completed: rows.filter((row) => row.status === "COMPLETED").length,
      cancelled: rows.filter((row) => ["CANCELLED", "REJECTED"].includes(row.status)).length,
      estimatedValue: active.reduce((sum, row) => sum + row.totalAmount, 0),
      receivedValue: paid.reduce((sum, row) => sum + (row.payment?.amount ?? 0), 0),
      receivableValue: active.filter((row) => row.paymentStatus === "UNPAID").reduce((sum, row) => sum + row.totalAmount, 0),
      unpaidCount: active.filter((row) => row.paymentStatus === "UNPAID").length,
      totalBilled: rows.reduce((sum, row) => sum + row.totalAmount, 0),
      totalGuests: rows.reduce((sum, row) => sum + row.guests, 0),
    },
    byStatus,
    byWorkflow,
    topServices: [...serviceMap.values()].sort((a, b) => b.count - a.count),
    nationalities: [...nationalityMap.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
    daily: [...dailyMap.entries()].map(([date, value]) => ({ date, ...value })).sort((a, b) => a.date.localeCompare(b.date)),
    bookings: rows.map((row) => ({
      id: row.id,
      code: row.code,
      date: row.date,
      startMinute: row.startMinute,
      endMinute: row.endMinute,
      guestName: row.guestName,
      guests: row.guests,
      serviceName: row.service.name,
      serviceCategory: row.service.category,
      durationMinutes: row.service.durationMinutes,
      totalAmount: row.totalAmount,
      paidAmount: row.payment?.amount ?? 0,
      method: row.payment?.method ?? null,
      paidAt: row.payment?.paidAt ?? null,
      therapists: row.therapists.map((t) => t.therapist.name).join(", "),
      therapistCount: row.therapists.length,
      status: row.status,
      paymentStatus: row.paymentStatus,
    })),
    transactions,
  };
}
