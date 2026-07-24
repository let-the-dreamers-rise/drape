import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase-admin";

export async function GET(_request: Request, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  const session = await adminDb().collection("try_on_sessions").doc(token).get();
  if (!session.exists) return NextResponse.json({ error: "This phone try-on link is no longer available." }, { status: 404 });
  const data = session.data()!;
  if (data.status !== "open" || data.expiresAt?.toDate?.() <= new Date()) return NextResponse.json({ error: "This phone try-on link has expired. Scan a fresh code from the dress." }, { status: 410 });
  return NextResponse.json({ tenantId: data.tenantId, productId: data.productId, title: data.title, imageUrl: `/api/public/shop/${data.tenantId}/items/${data.productId}/image`, expiresAt: data.expiresAt.toDate().toISOString() });
}
