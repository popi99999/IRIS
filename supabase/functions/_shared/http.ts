const DEFAULT_ALLOWED_ORIGINS = [
  "https://popi99999.github.io",
  "http://localhost:3000",
  "http://127.0.0.1:3000",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "http://localhost:8000",
  "http://127.0.0.1:8000",
  "http://localhost:8080",
  "http://127.0.0.1:8080",
  "http://localhost:5500",
  "http://127.0.0.1:5500",
];

function readAllowedOrigins(): string[] {
  const configured = (() => {
    try {
      return Deno.env.get("CORS_ALLOWED_ORIGINS") || Deno.env.get("PUBLIC_SITE_URL") || "";
    } catch {
      return "";
    }
  })();
  const origins = configured
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => {
      try {
        return new URL(entry).origin;
      } catch {
        return "";
      }
    })
    .filter(Boolean);
  return Array.from(new Set([...origins, ...DEFAULT_ALLOWED_ORIGINS]));
}

function resolveCorsOrigin(request?: Request): string {
  const allowedOrigins = readAllowedOrigins();
  const origin = request?.headers.get("origin") || request?.headers.get("Origin") || "";
  if (!origin) {
    return allowedOrigins[0];
  }
  return allowedOrigins.includes(origin) ? origin : allowedOrigins[0];
}

export function buildCorsHeaders(request?: Request) {
  return {
    "Access-Control-Allow-Origin": resolveCorsOrigin(request),
    "Access-Control-Allow-Headers":
      "authorization, x-client-info, apikey, content-type, x-webhook-signature, stripe-signature, x-request-id",
    "Access-Control-Allow-Methods": "POST,OPTIONS",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin",
  };
}

export const corsHeaders = buildCorsHeaders();

// Security headers applied to all Edge Function responses
export const securityHeaders = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "X-XSS-Protection": "1; mode=block",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Strict-Transport-Security": "max-age=63072000; includeSubDomains; preload",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(self), payment=(self)",
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Resource-Policy": "same-origin",
  "X-Permitted-Cross-Domain-Policies": "none",
};

export class HttpError extends Error {
  status: number;
  details?: unknown;

  constructor(message: string, status = 400, details?: unknown) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.details = details;
  }
}

export function isOptionsRequest(request: Request): boolean {
  return request.method.toUpperCase() === "OPTIONS";
}

export function handleOptions(request: Request): Response | null {
  if (!isOptionsRequest(request)) {
    return null;
  }
  return new Response("ok", { headers: buildCorsHeaders(request) });
}

export function jsonResponse(
  data: unknown,
  init: ResponseInit = {},
  request?: Request,
): Response {
  const headers = new Headers(init.headers);
  headers.set("content-type", "application/json; charset=utf-8");
  Object.entries(buildCorsHeaders(request)).forEach(([key, value]) => headers.set(key, value));
  Object.entries(securityHeaders).forEach(([key, value]) => headers.set(key, value));
  return new Response(JSON.stringify(data), { ...init, headers });
}

export function errorResponse(
  message: string,
  status = 400,
  details?: unknown,
  request?: Request,
): Response {
  return jsonResponse({
    ok: false,
    error: message,
    details,
  }, { status }, request);
}

export function withCors(response: Response, request?: Request): Response {
  const headers = new Headers(response.headers);
  Object.entries(buildCorsHeaders(request)).forEach(([key, value]) => headers.set(key, value));
  Object.entries(securityHeaders).forEach(([key, value]) => headers.set(key, value));
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
