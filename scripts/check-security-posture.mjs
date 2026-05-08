#!/usr/bin/env node

import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

async function read(relativePath) {
  return readFile(path.join(ROOT, relativePath), "utf8");
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

const headers = await read("_headers");
const http = await read("supabase/functions/_shared/http.ts");
const env = await read("supabase/functions/_shared/env.ts");
const maintenance = await read("supabase/functions/run-marketplace-maintenance/index.ts");
const releasePayout = await read("supabase/functions/release-payout/index.ts");
const checkout = await read("supabase/functions/create-checkout-session/index.ts");
const trackingWebhook = await read("supabase/functions/tracking-webhook/index.ts");
const stripeWebhook = await read("supabase/functions/stripe-webhook/index.ts");
const reportIssue = await read("supabase/functions/report-order-issue/index.ts");
const proCore = await read("professional-seller-core.mjs");

for (const requiredHeader of [
  "Cross-Origin-Opener-Policy: same-origin",
  "Cross-Origin-Resource-Policy: same-origin",
  "X-Permitted-Cross-Domain-Policies: none",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self' https://hooks.stripe.com",
  "upgrade-insecure-requests",
]) {
  assert(headers.includes(requiredHeader), `_headers missing hardening directive: ${requiredHeader}`);
}
assert(!/img-src[^;\n]*http:/.test(headers), "_headers still permits cleartext HTTP images.");

assert(!http.includes('"Access-Control-Allow-Origin": "*"'), "Edge Functions still allow wildcard CORS.");
assert(http.includes("CORS_ALLOWED_ORIGINS"), "Edge Functions do not support explicit CORS allowlist.");
assert(http.includes('"Access-Control-Allow-Methods": "POST,OPTIONS"'), "Edge Functions allow unnecessary HTTP methods.");
assert(http.includes('"Cross-Origin-Opener-Policy": "same-origin"'), "Edge Function responses are missing COOP.");
assert(http.includes('"Cross-Origin-Resource-Policy": "same-origin"'), "Edge Function responses are missing CORP.");

assert(env.includes("MAX_EDGE_BODY_BYTES"), "Edge Functions do not enforce a request body size limit.");
assert(env.includes("readTextBody"), "Edge Functions are missing the shared limited body reader.");
assert(env.includes('throw new HttpError("Invalid JSON body", 400)'), "Malformed JSON is not converted to a 400 response.");

assert(maintenance.includes("Cron secret is not configured"), "Maintenance function is open when CRON_SECRET is missing.");
assert(!maintenance.includes("if (!configured) {\n    return;"), "Maintenance function still silently allows missing CRON_SECRET.");
assert(maintenance.includes("timingSafeEqualString"), "Maintenance secret check is not timing-safe.");

assert(releasePayout.includes("Admin release reason is required"), "Admin payout release does not require an explicit reason.");
assert(!releasePayout.includes('body.reason || "Admin payout release"'), "Admin payout release still injects a default reason.");

assert(!checkout.includes("body.orderId ??"), "Checkout still trusts client-provided orderId.");
assert(!checkout.includes("body.orderNumber ??"), "Checkout still trusts client-provided orderNumber.");

assert(trackingWebhook.includes("readTextBody(request)"), "Tracking webhook does not use the limited raw body reader.");
assert(stripeWebhook.includes("readTextBody(request)"), "Stripe webhook does not use the limited raw body reader.");
assert(reportIssue.includes("sanitizeEvidenceList"), "Order issue evidence is not sanitized.");
assert(!proCore.includes("isPublicSafeUrl(url, { allowHttp: true })"), "Professional import image URLs still allow HTTP.");

console.log("IRIS security posture checks passed.");
