import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase-admin";
import { addMonth, createTrial, type Entitlement } from "@/domain/subscription";
import type { Actor } from "@/lib/server-auth";

export async function recordAiRun(input: { tenantId: string; ownerId: string; kind: string; model: string; status: "started" | "succeeded" | "failed"; detail?: string }) {
  const ref = adminDb().collection("ai_runs").doc();
  await ref.set({ ...input, createdAt: FieldValue.serverTimestamp() });
  return ref.id;
}

export async function createTenantForActor(actor: Actor, shopName: string, slug: string) {
  const db = adminDb();
  const ref = db.collection("tenants").doc(slug);
  const trial = createTrial();
  await db.runTransaction(async transaction => {
    const existing = await transaction.get(ref);
    if (existing.exists) {
      const members = existing.data()?.memberIds ?? [];
      if (!members.includes(actor.uid)) throw new Error("That boutique URL is already taken.");
      return;
    }
    transaction.set(ref, { name: shopName, slug, ownerId: actor.uid, ownerEmail: actor.email, memberIds: [actor.uid], createdAt: FieldValue.serverTimestamp(), entitlement: trial, status: "trial" });
    transaction.set(ref.collection("members").doc(actor.uid), { email: actor.email, name: actor.name, role: "owner", createdAt: FieldValue.serverTimestamp() });
    transaction.set(ref.collection("events").doc(), { type: "tenant.created", actorId: actor.uid, at: FieldValue.serverTimestamp() });
  });
  return { slug, entitlement: trial };
}

export async function grantMonth(tenantId: string, source: "paypal" | "upi" | "admin", actorId: string) {
  const ref = adminDb().collection("tenants").doc(tenantId);
  let entitlement: Entitlement | undefined;
  await adminDb().runTransaction(async transaction => {
    const tenant = await transaction.get(ref);
    if (!tenant.exists) throw new Error("Tenant not found");
    entitlement = addMonth((tenant.data()?.entitlement as Entitlement | undefined) ?? null, source);
    transaction.update(ref, { entitlement, status: "active", updatedAt: FieldValue.serverTimestamp() });
    transaction.set(ref.collection("events").doc(), { type: "subscription.month_granted", source, actorId, entitlement, at: FieldValue.serverTimestamp() });
  });
  return entitlement!;
}
