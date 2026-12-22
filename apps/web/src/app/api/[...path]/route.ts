import { createServer } from "node:http";
import { getApiBaseUrl } from "@/lib/api-config";
import { app as apiApp } from "../../../../../api/src/app";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Proxy /api/* untuk semua mode deploy Vercel:
 *
 * 1. `API_URL` diisi  -> diteruskan ke API Express eksternal (Railway/Render/VPS).
 * 2. `API_URL` kosong -> API Express dijalankan langsung di dalam fungsi
 *    serverless Vercel ini (satu deployment dengan web + database Neon/Supabase).
 *
 * Frontend selalu memanggil `/api/...` dari origin yang sama sehingga cookie
 * sesi HttpOnly tetap same-origin tanpa perlu konfigurasi CORS tambahan.
 */

const globalForApi = globalThis as unknown as {
  __bpsBuiltinApiPort?: Promise<number>;
};

function startBuiltinServer(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer(apiApp);
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (!address || typeof address === "string") {
        reject(new Error("Gagal mendapatkan port API internal."));
        return;
      }
      // Jangan menahan proses tetap hidup di luar siklus request.
      server.unref();
      resolve(address.port);
    });
  });
}

function getBuiltinPort(): Promise<number> {
  if (!globalForApi.__bpsBuiltinApiPort) {
    globalForApi.__bpsBuiltinApiPort = startBuiltinServer().catch((error) => {
      globalForApi.__bpsBuiltinApiPort = undefined;
      throw error;
    });
  }
  return globalForApi.__bpsBuiltinApiPort;
}

async function toWebResponse(response: Response): Promise<Response> {
  const headers = new Headers();
  response.headers.forEach((value, key) => {
    const lower = key.toLowerCase();
    if (
      lower === "set-cookie" ||
      lower === "content-encoding" ||
      lower === "content-length" ||
      lower === "transfer-encoding" ||
      lower === "connection"
    ) {
      return;
    }
    headers.append(key, value);
  });

  const getSetCookie = (response.headers as Headers & { getSetCookie?: () => string[] }).getSetCookie;
  if (typeof getSetCookie === "function") {
    for (const cookie of getSetCookie.call(response.headers)) {
      headers.append("set-cookie", cookie);
    }
  } else {
    const single = response.headers.get("set-cookie");
    if (single) headers.append("set-cookie", single);
  }

  const noBody = response.status === 204 || response.status === 205 || response.status === 304;
  const body = noBody ? null : await response.arrayBuffer();
  return new Response(body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

async function buildInit(request: Request): Promise<RequestInit> {
  const headers = new Headers(request.headers);
  headers.delete("host");
  headers.delete("content-length");

  const init: RequestInit = {
    method: request.method,
    headers,
    redirect: "manual",
    cache: "no-store",
  };

  if (request.method !== "GET" && request.method !== "HEAD") {
    const body = await request.arrayBuffer();
    if (body.byteLength > 0) init.body = body;
  }
  return init;
}

async function forwardTo(request: Request, baseUrl: string, preserveHost: boolean): Promise<Response> {
  const url = new URL(request.url);
  const init = await buildInit(request);
  const headers = init.headers as Headers;

  if (preserveHost) {
    const host = request.headers.get("host");
    if (host) headers.set("x-forwarded-host", host);
    headers.set("x-forwarded-proto", url.protocol.replace(":", ""));
  }

  let response: Response;
  try {
    response = await fetch(`${baseUrl}${url.pathname}${url.search}`, init);
  } catch (error) {
    console.error("[web/api] gagal meneruskan request ke API:", error);
    return Response.json(
      { error: "Server reservasi tidak dapat dijangkau. Silakan coba lagi.", code: "API_UNREACHABLE" },
      { status: 502 },
    );
  }
  return toWebResponse(response);
}

async function handle(request: Request): Promise<Response> {
  const externalBase = getApiBaseUrl();
  if (externalBase) {
    return forwardTo(request, externalBase, false);
  }

  const port = await getBuiltinPort();
  return forwardTo(request, `http://127.0.0.1:${port}`, true);
}

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const PATCH = handle;
export const DELETE = handle;
export const OPTIONS = handle;
export const HEAD = handle;
