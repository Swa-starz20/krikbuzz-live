import { createHash, ECDH } from "node:crypto";
import webPush from "web-push";
import type { Ball } from "../shared/cricket";
import { deliveryFact } from "../shared/commentary.ts";
import { HttpError } from "./http.ts";

export type PushSecrets = { VAPID_PUBLIC_KEY?: string; VAPID_PRIVATE_KEY?: string; PUSH_DIAGNOSTICS?: string };
export type PushSubscriptionData = { endpoint: string; keys: { p256dh: string; auth: string } };
export type PushJob = { id: string; lease: string; subscription: PushSubscriptionData; ball: Ball };
export type PushResult = { id: string; lease: string; outcome: "advance" | "remove" | "retry" };
export const wicketAlertTtlMs = 180_000;

// Only documented provider origins and token paths are permitted. Never follow redirects.
const endpoints = new Map([
  ["fcm.googleapis.com", /^\/(?:wp|fcm\/send)\/[\w:-]+$/],
  ["jmt17.google.com", /^\/fcm\/send\/[\w:-]+$/],
  ["updates.push.services.mozilla.com", /^\/wpush\/v2\/[\w-]+$/],
]);

export function pushEndpoint(value: unknown) {
  if (typeof value !== "string" || value.length > 1_024) throw new HttpError(400, "Invalid push endpoint");
  const url = URL.parse(value);
  if (!url || url.protocol !== "https:" || url.href !== value
    || url.username || url.password || url.port || url.search || url.hash
    || !endpoints.get(url.hostname)?.test(url.pathname)) {
    throw new HttpError(400, "Unsupported push endpoint");
  }
  return value;
}

function validKey(value: unknown, length: number): value is string {
  if (typeof value !== "string" || value.length !== Math.ceil(length * 4 / 3) || !/^[\w-]+$/.test(value)) return false;
  const bytes = Buffer.from(value, "base64url");
  if (bytes.length !== length || bytes.toString("base64url") !== value) return false;
  if (length !== 65) return true;
  if (bytes[0] !== 4) return false;
  try {
    ECDH.convertKey(bytes, "prime256v1");
    return true;
  } catch {
    return false;
  }
}

export function parsePushSubscription(data: Record<string, unknown>): PushSubscriptionData {
  const endpoint = pushEndpoint(data.endpoint);
  const keys = data.keys as Partial<PushSubscriptionData["keys"]> | undefined;
  if (!validKey(keys?.p256dh, 65) || !validKey(keys.auth, 16)) throw new HttpError(400, "Invalid push subscription keys");
  return { endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } };
}

export function subscriptionId(endpoint: string) {
  return createHash("sha256").update(endpoint).digest("base64url");
}

export function pushConfig(env: PushSecrets) {
  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY) return null;
  return { publicKey: env.VAPID_PUBLIC_KEY, privateKey: env.VAPID_PRIVATE_KEY };
}

export async function sendWicket(job: PushJob, config: NonNullable<ReturnType<typeof pushConfig>>, origin: string) {
  const { id, lease, subscription, ball } = job;
  const result: PushResult & { status?: number } = { id, lease, outcome: "advance" };
  const remaining = Math.floor((ball.createdAt + wicketAlertTtlMs - Date.now()) / 1_000);
  if (remaining < 1 || ball.kind !== "wicket") return result;
  try {
    const endpoint = pushEndpoint(subscription.endpoint);
    const tag = `wicket-${ball.cycle}-${ball.seq}`;
    const { headers, body } = webPush.generateRequestDetails(subscription, JSON.stringify({
      cycle: ball.cycle,
      seq: ball.seq,
      body: `${deliveryFact(ball)} · Cycle ${ball.cycle}, delivery ${ball.seq}.`,
    }), { TTL: remaining, urgency: "normal", topic: tag, vapidDetails: { ...config, subject: origin } });
    const response = await fetch(endpoint, {
      method: "POST",
      headers: Object.fromEntries(Object.entries(headers).map(([key, value]) => [key, String(value)])),
      body: new Uint8Array(body),
      redirect: "manual",
      signal: AbortSignal.timeout(4_000),
    });
    result.status = response.status;
    if ([404, 410].includes(response.status)) result.outcome = "remove";
    if ([429, 503].includes(response.status)) result.outcome = "retry";
    await response.body?.cancel();
  } catch {
    // A lost response can mean the provider already accepted it. Avoid resending that wicket.
  }
  return result;
}
