import { FieldValue } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { z } from "zod";
import { adminDb } from "@/lib/firebase-admin";
import { isResponse, requireActor, requireTenantAccess, requireTenantMember } from "@/lib/server-auth";

const updateSchema = z.object({ tenantId: z.string().min(3).max(80).regex(/^[a-z0-9-]+$/), status: z.enum(["draft", "published", "archived"]), priceCents: z.number().int().min(0).max(10_000_000).nullable().optional() });

export async function PATCH(request: Request, context: RouteContext<"/api/tenant/catalogue/[itemId]">) {
  const actor = await requireActor(request); if (isResponse(actor)) return actor;
  const parsed = updateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid catalogue update." }, { status: 400 });
  const allowed = await requireTenantMember(actor, parsed.data.tenantId); if (isResponse(allowed)) return allowed;
  const access = await requireTenantAccess(parsed.data.tenantId); if (isResponse(access)) return access;
  const { itemId } = await context.params;
  const ref = adminDb().collection("tenants").doc(parsed.data.tenantId).collection("catalogue").doc(itemId);
  if (!(await ref.get()).exists) return NextResponse.json({ error: "Catalogue item not found." }, { status: 404 });
  await ref.update({ status: parsed.data.status, ...(parsed.data.priceCents !== undefined ? { priceCents: parsed.data.priceCents } : {}), updatedAt: FieldValue.serverTimestamp(), updatedBy: actor.uid });
  await ref.parent.parent!.collection("events").doc().set({ type: `catalogue.${parsed.data.status}`, itemId, actorId: actor.uid, at: FieldValue.serverTimestamp() });
  return NextResponse.json({ ok: true, status: parsed.data.status });
}
