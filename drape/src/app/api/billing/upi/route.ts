import { FieldValue } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { upiSubmissionSchema, friendlyZodError } from "@/domain/validation";
import { isResponse, requireActor, requireTenantMember } from "@/lib/server-auth";
import { adminDb } from "@/lib/firebase-admin";

export async function POST(request: Request) {
  const actor = await requireActor(request); if (isResponse(actor)) return actor;
  const parsed = upiSubmissionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: friendlyZodError(parsed.error) }, { status: 400 });
  const membership = await requireTenantMember(actor, parsed.data.tenantId); if (isResponse(membership)) return membership;
  const duplicate = await adminDb().collection("upi_submissions").where("transactionId", "==", parsed.data.transactionId).limit(1).get();
  if (!duplicate.empty) return NextResponse.json({ error: "That transaction ID has already been submitted." }, { status: 409 });
  const ref = adminDb().collection("upi_submissions").doc();
  await ref.set({ ...parsed.data, ownerId: actor.uid, ownerEmail: actor.email, status: "pending", createdAt: FieldValue.serverTimestamp() });
  await adminDb().collection("tenants").doc(parsed.data.tenantId).collection("events").doc().set({ type: "upi.submitted", submissionId: ref.id, actorId: actor.uid, at: FieldValue.serverTimestamp() });
  return NextResponse.json({ submissionId: ref.id, status: "pending" }, { status: 201 });
}
