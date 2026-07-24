import { FieldValue } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { z } from "zod";
import { adminDb } from "@/lib/firebase-admin";
import { isPlatformAdmin, isResponse, requireActor } from "@/lib/server-auth";
import { grantMonth } from "@/lib/server-data";

const requestSchema = z.object({ action: z.enum(["allow_month", "disallow"]) });

export async function POST(request: Request, context: RouteContext<"/api/admin/tenants/[tenantId]/access">) {
  const actor = await requireActor(request); if (isResponse(actor)) return actor;
  if (!isPlatformAdmin(actor)) return NextResponse.json({ error: "Platform admin access required." }, { status: 403 });
  const payload = requestSchema.safeParse(await request.json().catch(() => null));
  if (!payload.success) return NextResponse.json({ error: "Choose allow_month or disallow." }, { status: 400 });
  const { tenantId } = await context.params;
  const ref = adminDb().collection("tenants").doc(tenantId);
  if (!(await ref.get()).exists) return NextResponse.json({ error: "Tenant not found." }, { status: 404 });
  if (payload.data.action === "allow_month") return NextResponse.json({ entitlement: await grantMonth(tenantId, "admin", actor.uid) });
  await ref.update({ status: "paused", "entitlement.state": "paused", updatedAt: FieldValue.serverTimestamp() });
  await ref.collection("events").doc().set({ type: "access.disallowed", actorId: actor.uid, at: FieldValue.serverTimestamp() });
  return NextResponse.json({ ok: true, state: "paused" });
}
