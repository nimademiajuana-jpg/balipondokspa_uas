import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { sessionMiddleware } from "./lib/auth.js";
import { errorHandler, notFoundHandler } from "./lib/http.js";
import { authRouter } from "./routes/auth.js";
import { publicRouter } from "./routes/public.js";
import { customerRouter } from "./routes/customer.js";
import { adminRouter } from "./routes/admin/index.js";
import { notificationsRouter } from "./routes/notifications.js";
import { prisma } from "./lib/prisma.js";

/**
 * Express app tanpa `listen()` agar bisa dipakai bersama:
 * - `index.ts` (server lokal / Docker / Railway / Render)
 * - route handler Vercel di `apps/web/src/app/api/[...path]/route.ts`
 */
export function createApp() {
  const app = express();
  const webOrigin = process.env.WEB_ORIGIN ?? "http://localhost:3000";

  // Di belakang proxy (Vercel/Render/Railway), percayai header X-Forwarded-*
  // agar rate limit membaca IP klien dan cookie Secure terbentuk benar.
  app.set("trust proxy", 1);
  app.disable("x-powered-by");
  app.use(helmet({ crossOriginResourcePolicy: false }));
  app.use(
    cors({
      origin: [webOrigin, "http://localhost:3000", "http://127.0.0.1:3000"],
      credentials: true,
    }),
  );
  app.use(express.json({ limit: "200kb" }));
  app.use(cookieParser());
  app.use(sessionMiddleware());

  app.get("/api/health", async (_req, res) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      res.json({ ok: true, service: "bali-pondok-spa-api", database: "up" });
    } catch {
      res.status(503).json({ ok: false, database: "down" });
    }
  });

  // Rate limiting is applied only to sensitive actions (login/register and
  // reservation creation). Read endpoints must stay available because the
  // Next.js server components call them on every page render.
  app.use("/api/auth", authRouter);
  app.use("/api/notifications", notificationsRouter);
  app.use("/api/my", customerRouter);
  app.use("/api/admin", adminRouter);
  app.use("/api", publicRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

export const app = createApp();
