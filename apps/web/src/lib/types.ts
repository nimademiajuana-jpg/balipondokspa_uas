export type Role = "ADMIN" | "CUSTOMER";

export type AuthUser = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: Role;
  profile?: {
    nationality: string | null;
    dateOfBirth: string | null;
    gender: string | null;
  } | null;
};

export type Service = {
  id: string;
  name: string;
  slug: string;
  description: string;
  descriptionEn?: string;
  price: number;
  durationMinutes: number;
  requiredTherapists: number;
  category: "SERVICE" | "PACKAGE";
  isActive: boolean;
  _count?: { reservations: number };
};

export type Therapist = {
  id: string;
  name: string;
  phone: string | null;
  notes: string | null;
  isActive: boolean;
  schedules: { id?: string; dayOfWeek: number; startMinute: number; endMinute: number }[];
  timeOffs?: { id: string; date: string; startMinute: number | null; endMinute: number | null; reason: string | null }[];
  assignments?: {
    reservation: {
      id: string;
      code: string;
      guestName?: string;
      startMinute: number;
      endMinute: number;
      status: string;
      paymentStatus: string;
      service: { name: string };
    };
  }[];
};

export type Bed = {
  id: string;
  name: string;
  area: string;
  isActive?: boolean;
  status?: "AVAILABLE" | "UNAVAILABLE";
  current?: {
    id: string;
    code: string;
    guestName: string;
    startMinute: number;
    endMinute: number;
    service: { name: string };
  } | null;
};

export type Payment = {
  id: string;
  amount: number;
  method: "CASH" | "DEBIT" | "CREDIT";
  paidAt: string;
};

export type Reservation = {
  id: string;
  code: string;
  customerId: string | null;
  guestName: string;
  guestPhone: string;
  guestEmail: string | null;
  nationality?: string | null;
  serviceId: string;
  date: string;
  startMinute: number;
  endMinute: number;
  guests: number;
  notes: string | null;
  status: "PENDING" | "CONFIRMED" | "RESCHEDULED" | "REJECTED" | "CANCELLED" | "COMPLETED";
  paymentStatus: "UNPAID" | "PAID";
  totalAmount: number;
  requiredTherapists: number;
  rejectionReason?: string | null;
  cancelReason?: string | null;
  confirmedAt?: string | null;
  createdAt: string;
  service: Service;
  therapists: { id: string; therapist: { id: string; name: string } }[];
  bed: Bed | null;
  payment: Payment | null;
  customer?: { id: string; name: string; email: string } | null;
  events?: { id: string; type: string; note: string | null; actorRole: string; createdAt: string }[];
  emailLogs?: {
    id: string;
    type: string;
    recipient: string | null;
    status: string;
    error: string | null;
    sentAt: string | null;
    createdAt: string;
  }[];
};

export type Settings = {
  id?: number;
  spaName: string;
  address: string;
  phone: string;
  email: string;
  mapsUrl: string;
  openMinute: number;
  closeMinute: number;
  bufferMinutes: number;
  cancellationCutoffHours: number | null;
  demoMode: boolean;
};

export type AvailabilityOption = {
  id: string;
  name: string;
  area?: string;
  available: boolean;
  reason: string | null;
};

export type Availability = {
  therapists: AvailabilityOption[];
  beds: AvailabilityOption[];
  settings: { openMinute: number; closeMinute: number; bufferMinutes: number };
};

export type NotificationItem = {
  id: string;
  recipientRole: "ADMIN" | "CUSTOMER";
  reservationId: string | null;
  reservationCode: string | null;
  type: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
};

export type CalendarResponse = {
  from: string;
  to: string;
  reservations: Reservation[];
  therapists: {
    id: string;
    name: string;
    schedules: { dayOfWeek: number; startMinute: number; endMinute: number }[];
    timeOffs: { date: string; startMinute: number | null; endMinute: number | null; reason: string | null }[];
  }[];
  beds: Bed[];
  settings: { openMinute: number; closeMinute: number; bufferMinutes: number; demoMode: boolean };
};

export type CustomerSummary = {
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

export type CustomerNote = {
  id: string;
  phone: string;
  body: string;
  authorName: string;
  createdAt: string;
};

export type CustomerDetail = {
  phone: string;
  name: string;
  email: string | null;
  isMember: boolean;
  userId: string | null;
  profile: { nationality: string | null; dateOfBirth: string | null; gender: string | null } | null;
  notes: CustomerNote[];
  reservations: Reservation[];
  payments: {
    id: string;
    amount: number;
    method: string;
    paidAt: string;
    reservation: { id: string; code: string; date: string; service: string };
  }[];
  treatments: { name: string; count: number; lastDate: string }[];
  stats: {
    reservationCount: number;
    completedCount: number;
    cancelledCount: number;
    totalPaid: number;
    lastVisit: string | null;
    nextVisit: string | null;
  };
};
