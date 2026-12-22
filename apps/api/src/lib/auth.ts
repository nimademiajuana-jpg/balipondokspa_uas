import type { NextFunction, Request, Response } from "express";
import { SignJWT, jwtVerify } from "jose";
import { ApiError } from "./http.js";

export type SessionUser = {
  id: string;
  email: string;
  name: string;
  role: "ADMIN" | "CUSTOMER";
};

const COOKIE_NAME = "bps_session";
const DEV_FALLBACK_SECRET = "dev-only-insecure-secret-please-change";

function getSessionSecret() {
  const sessionSecret = process.env.SESSION_SECRET?.trim();
  if (process.env.NODE_ENV === "production") {
    if (!sessionSecret) {
      throw new Error(
        "SESSION_SECRET wajib diisi di production (minimal 32 karakter acak). Aplikasi berhenti agar sesi tidak memakai secret default.",
      );
    }
    if (sessionSecret === DEV_FALLBACK_SECRET) {
      throw new Error("SESSION_SECRET masih memakai nilai default. Ganti dengan secret acak sebelum production.");
    }
  }
  return new TextEncoder().encode(sessionSecret ?? DEV_FALLBACK_SECRET);
}

export async function createSessionToken(user: SessionUser): Promise<string> {
  return new SignJWT({ email: user.email, name: user.name, role: user.role })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getSessionSecret());
}

export async function readSessionToken(token: string): Promise<SessionUser | null> {
  try {
    const { payload } = await jwtVerify(token, getSessionSecret());
    if (!payload.sub || typeof payload.role !== "string") return null;
    return {
      id: payload.sub,
      email: String(payload.email ?? ""),
      name: String(payload.name ?? ""),
      role: payload.role === "ADMIN" ? "ADMIN" : "CUSTOMER",
    };
  } catch {
    return null;
  }
}

export async function setSessionCookie(res: Response, user: SessionUser) {
  const token = await createSessionToken(user);
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

export function clearSessionCookie(res: Response) {
  res.clearCookie(COOKIE_NAME, { path: "/" });
}

export async function optionalUser(req: Request): Promise<SessionUser | null> {
  const token = req.cookies?.[COOKIE_NAME];
  if (!token) return null;
  return readSessionToken(token);
}

export async function requireUser(req: Request): Promise<SessionUser> {
  const user = await optionalUser(req);
  if (!user) throw new ApiError(401, "Silakan masuk terlebih dahulu.", "UNAUTHORIZED");
  return user;
}

export async function requireAdmin(req: Request): Promise<SessionUser> {
  const user = await requireUser(req);
  if (user.role !== "ADMIN") {
    throw new ApiError(403, "Halaman ini hanya untuk admin.", "FORBIDDEN");
  }
  return user;
}

export function sessionMiddleware() {
  return async (req: Request, _res: Response, next: NextFunction) => {
    try {
      (req as Request & { user?: SessionUser }).user = (await optionalUser(req)) ?? undefined;
      next();
    } catch {
      next();
    }
  };
}

export function currentUser(req: Request): SessionUser | null {
  return (req as Request & { user?: SessionUser }).user ?? null;
}
