import { randomUUID } from "crypto";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { tryOnSessionSchema, friendlyZodError } from "@/domain/validation";
import { adminDb } from "@/lib/firebase-admin";
import { isResponse, requireTenantAccess } from "@/lib/server-auth";
import { rateLimit } from "@/lib/rate-limit";

export async function POST(request: Request) {
  const limited = rateLimit(request, { key: "try-on-session", limit: 20, windowMs: 60 * 60 * 1000 }); if (limited) return limited;
  const parsed = tryOnSessionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: friendlyZodError(parsed.error) }, { status: 400 });
  const access = await requireTenantAccess(parsed.data.tenantId); if (isResponse(access)) return access;
  const product = await adminDb().collection("tenants").doc(parsed.data.tenantId).collection("catalogue").doc(parsed.data.productId).get();
  if (!product.exists || product.data()?.status !== "published") return NextResponse.json({ error: "Publish this dress before creating a phone try-on link." }, { status: 409 });
  const token = randomUUID(); const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
  await adminDb().collection("try_on_sessions").doc(token).set({ tenantId: parsed.data.tenantId, productId: parsed.data.productId, title: product.data()?.title, createdAt: FieldValue.serverTimestamp(), expiresAt: Timestamp.fromDate(expiresAt), status: "open" });
  const origin = new URL(request.url).origin;
  return NextResponse.json({ token, expiresAt: expiresAt.toISOString(), mobileUrl: `${origin}/try/${token}` }, { status: 201 });
}
