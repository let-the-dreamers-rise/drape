import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase-admin";
import { grantMonth } from "@/lib/server-data";

type PayPalEvent = { id?: string; event_type?: string; resource?: { id?: string; custom_id?: string; subscriber?: { email_address?: string } } };

function paypalBaseUrl() { return process.env.PAYPAL_MODE === "live" ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com"; }

async function paypalToken() {
  const id = process.env.PAYPAL_CLIENT_ID; const secret = process.env.PAYPAL_CLIENT_SECRET;
  if (!id || !secret) throw new Error("PayPal merchant credentials are not configured.");
  const response = await fetch(`${paypalBaseUrl()}/v1/oauth2/token`, { method: "POST", headers: { authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`, "content-type": "application/x-www-form-urlencoded" }, body: "grant_type=client_credentials" });
  if (!response.ok) throw new Error("Could not authenticate PayPal webhook verification.");
  return (await response.json()).access_token as string;
}

async function verifyPayPalWebhook(request: Request, event: PayPalEvent) {
  const webhookId = process.env.PAYPAL_WEBHOOK_ID;
  if (!webhookId) return false;
  const token = await paypalToken();
  const response = await fetch(`${paypalBaseUrl()}/v1/notifications/verify-webhook-signature`, { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify({ auth_algo: request.headers.get("paypal-auth-algo"), cert_url: request.headers.get("paypal-cert-url"), transmission_id: request.headers.get("paypal-transmission-id"), transmission_sig: request.headers.get("paypal-transmission-sig"), transmission_time: request.headers.get("paypal-transmission-time"), webhook_id: webhookId, webhook_event: event }) });
  return response.ok && (await response.json()).verification_status === "SUCCESS";
}

export async function POST(request: Request) {
  const event = await request.json().catch(() => null) as PayPalEvent | null;
  if (!event?.id || !event.event_type) return NextResponse.json({ error: "Invalid PayPal event." }, { status: 400 });
  try {
    if (!(await verifyPayPalWebhook(request, event))) return NextResponse.json({ error: "PayPal signature verification failed." }, { status: 401 });
    const receipt = adminDb().collection("paypal_events").doc(event.id);
    if ((await receipt.get()).exists) return NextResponse.json({ received: true, duplicate: true });
    await receipt.set({ eventType: event.event_type, subscriptionId: event.resource?.id ?? null, receivedAt: new Date().toISOString(), status: "received" });
    if (event.event_type !== "BILLING.SUBSCRIPTION.PAYMENT.COMPLETED") return NextResponse.json({ received: true });
    const tenantId = event.resource?.custom_id;
    if (!tenantId) return NextResponse.json({ received: true, ignored: "subscription has no Drape tenant reference" });
    const entitlement = await grantMonth(tenantId, "paypal", `paypal:${event.resource?.id ?? event.id}`);
    await receipt.update({ tenantId, entitlement, appliedAt: new Date().toISOString(), status: "completed" });
    return NextResponse.json({ received: true, entitlement });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "PayPal webhook failed." }, { status: 502 });
  }
}
