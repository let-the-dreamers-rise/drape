import { NextResponse } from "next/server";
import { z } from "zod";
import { accessFor, type Entitlement } from "@/domain/subscription";
import { adminDb } from "@/lib/firebase-admin";
import { paymentConfig } from "@/lib/config";
import { isResponse, requireActor, requireTenantMember } from "@/lib/server-auth";

const querySchema = z.object({ tenantId: z.string().min(3).max(80).regex(/^[a-z0-9-]+$/) });

export async function GET(request: Request) {
  const actor = await requireActor(request); if (isResponse(actor)) return actor;
  const parsed = querySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!parsed.success) return NextResponse.json({ error: "A valid tenantId is required." }, { status: 400 });
  const membership = await requireTenantMember(actor, parsed.data.tenantId); if (isResponse(membership)) return membership;
  const tenant = await adminDb().collection("tenants").doc(parsed.data.tenantId).get();
  const entitlement = tenant.data()?.entitlement as Entitlement | undefined;
  const pending = await adminDb().collection("upi_submissions").where("tenantId", "==", parsed.data.tenantId).where("status", "==", "pending").limit(1).get();
  const payment = paymentConfig();
  return NextResponse.json({
    entitlement,
    accessState: entitlement ? accessFor(entitlement) : "expired",
    pendingUpi: pending.empty ? null : { id: pending.docs[0].id, ...pending.docs[0].data() },
    payment,
  });
}
