import { NextResponse } from "next/server";
import { accessFor, type Entitlement } from "@/domain/subscription";
import { adminAuth, adminDb } from "@/lib/firebase-admin";
import { platformAdminEmails } from "@/lib/config";

export const PLATFORM_ADMIN_EMAIL = process.env.PLATFORM_ADMIN_EMAIL || "veddixit195@gmail.com";

export type Actor = { uid: string; email: string; name: string | null; platformAdmin: boolean };

export async function requireActor(request: Request): Promise<Actor | NextResponse> {
  const header = request.headers.get("authorization");
  if (!header?.startsWith("Bearer ")) return NextResponse.json({ error: "Sign in is required." }, { status: 401 });
  try {
    const token = await adminAuth().verifyIdToken(header.slice(7));
    if (!token.email) return NextResponse.json({ error: "Your Google account must include an email." }, { status: 403 });
    return { uid: token.uid, email: token.email.toLowerCase(), name: token.name ?? null, platformAdmin: token.platformAdmin === true };
  } catch {
    return NextResponse.json({ error: "Your sign-in session has expired. Sign in again." }, { status: 401 });
  }
}

export function isPlatformAdmin(actor: Actor) { return actor.platformAdmin || platformAdminEmails().includes(actor.email); }

export async function requireTenantMember(actor: Actor, tenantId: string): Promise<true | NextResponse> {
  const tenant = await adminDb().collection("tenants").doc(tenantId).get();
  if (!tenant.exists) return NextResponse.json({ error: "Boutique not found." }, { status: 404 });
  const members = tenant.data()?.memberIds;
  if (isPlatformAdmin(actor) || (Array.isArray(members) && members.includes(actor.uid))) return true;
  return NextResponse.json({ error: "You do not belong to this boutique." }, { status: 403 });
}

export async function requireTenant(tenantId: string): Promise<true | NextResponse> {
  const tenant = await adminDb().collection("tenants").doc(tenantId).get();
  if (!tenant.exists || tenant.data()?.visibility === "disabled") return NextResponse.json({ error: "Boutique not found." }, { status: 404 });
  return true;
}

export async function requireTenantAccess(tenantId: string): Promise<true | NextResponse> {
  const tenant = await adminDb().collection("tenants").doc(tenantId).get();
  if (!tenant.exists || tenant.data()?.visibility === "disabled") return NextResponse.json({ error: "Boutique not found." }, { status: 404 });
  const entitlement = tenant.data()?.entitlement as Entitlement | undefined;
  if (!entitlement) return NextResponse.json({ error: "This boutique has not completed setup." }, { status: 402 });
  const state = accessFor(entitlement);
  if (state === "trial" || state === "active") return true;
  const detail = state === "pending_upi" ? "Payment is awaiting platform approval." : "Payment approval is required to keep this boutique live.";
  return NextResponse.json({ error: detail, accessState: state }, { status: 402 });
}

export function isResponse(value: unknown): value is NextResponse { return value instanceof NextResponse; }
