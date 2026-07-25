import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase-admin";
import { addMonth, createTrial, type Entitlement } from "@/domain/subscription";
import { paymentConfig } from "@/lib/config";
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

export async function markUpiPending(input: { tenantId: string; submissionId: string; actor: Actor }) {
  const ref = adminDb().collection("tenants").doc(input.tenantId);
  await adminDb().runTransaction(async transaction => {
    const tenant = await transaction.get(ref);
    if (!tenant.exists) throw new Error("Tenant not found");
    transaction.update(ref, { status: "pending_upi", "entitlement.state": "pending_upi", updatedAt: FieldValue.serverTimestamp() });
    transaction.set(ref.collection("events").doc(), { type: "upi.pending_review", submissionId: input.submissionId, actorId: input.actor.uid, at: FieldValue.serverTimestamp() });
  });
}

export async function approveUpiSubmission(submissionId: string, actor: Actor) {
  const db = adminDb();
  const submissionRef = db.collection("upi_submissions").doc(submissionId);
  let entitlement: Entitlement | undefined;
  await db.runTransaction(async transaction => {
    const submission = await transaction.get(submissionRef);
    if (!submission.exists) throw new Error("UPI submission not found.");
    const data = submission.data()!;
    const payment = paymentConfig();
    if (data.status !== "pending") throw new Error("Only pending UPI payments can be approved.");
    if (data.amountInr !== payment.monthlyPriceInr) throw new Error(`UPI amount must be ₹${payment.monthlyPriceInr}.`);
    const tenantRef = db.collection("tenants").doc(data.tenantId);
    const tenant = await transaction.get(tenantRef);
    if (!tenant.exists) throw new Error("Tenant not found.");
    entitlement = addMonth((tenant.data()?.entitlement as Entitlement | undefined) ?? null, "upi");
    transaction.update(tenantRef, { entitlement, status: "active", updatedAt: FieldValue.serverTimestamp() });
    transaction.set(tenantRef.collection("events").doc(), { type: "subscription.month_granted", source: "upi", actorId: actor.uid, submissionId, entitlement, at: FieldValue.serverTimestamp() });
    transaction.update(submissionRef, { status: "approved", approvedBy: actor.email, approvedAt: FieldValue.serverTimestamp(), entitlement });
  });
  return entitlement!;
}

export async function rejectUpiSubmission(submissionId: string, actor: Actor, reason: string) {
  const db = adminDb();
  const submissionRef = db.collection("upi_submissions").doc(submissionId);
  await db.runTransaction(async transaction => {
    const submission = await transaction.get(submissionRef);
    if (!submission.exists) throw new Error("UPI submission not found.");
    const data = submission.data()!;
    if (data.status !== "pending") throw new Error("Only pending UPI payments can be rejected.");
    const tenantRef = db.collection("tenants").doc(data.tenantId);
    transaction.update(submissionRef, { status: "rejected", rejectedBy: actor.email, rejectedAt: FieldValue.serverTimestamp(), rejectionReason: reason });
    transaction.update(tenantRef, { status: "paused", "entitlement.state": "paused", updatedAt: FieldValue.serverTimestamp() });
    transaction.set(tenantRef.collection("events").doc(), { type: "upi.rejected", submissionId, actorId: actor.uid, reason, at: FieldValue.serverTimestamp() });
  });
}
