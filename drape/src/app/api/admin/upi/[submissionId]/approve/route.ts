import { FieldValue } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase-admin";
import { isPlatformAdmin, isResponse, requireActor } from "@/lib/server-auth";
import { grantMonth } from "@/lib/server-data";

export async function POST(request: Request, context: RouteContext<"/api/admin/upi/[submissionId]/approve">) {
  const actor = await requireActor(request); if (isResponse(actor)) return actor;
  if (!isPlatformAdmin(actor)) return NextResponse.json({ error: "Platform admin access required." }, { status: 403 });
  const { submissionId } = await context.params;
  const ref = adminDb().collection("upi_submissions").doc(submissionId);
  const submission = await ref.get();
  if (!submission.exists) return NextResponse.json({ error: "UPI submission not found." }, { status: 404 });
  const data = submission.data()!;
  if (data.status === "approved") return NextResponse.json({ error: "This UPI payment is already approved." }, { status: 409 });
  const entitlement = await grantMonth(data.tenantId, "upi", actor.uid);
  await ref.update({ status: "approved", approvedBy: actor.email, approvedAt: FieldValue.serverTimestamp(), entitlement });
  return NextResponse.json({ ok: true, entitlement });
}
