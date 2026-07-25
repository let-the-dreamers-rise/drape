import { GoogleAuth } from "google-auth-library";
import { NextResponse } from "next/server";
import { tryOnRequestSchema, friendlyZodError } from "@/domain/validation";
import { isResponse, requireActor, requireTenantAccess } from "@/lib/server-auth";
import { adminDb, adminStorage } from "@/lib/firebase-admin";
import { recordAiRun } from "@/lib/server-data";
import { FieldValue } from "firebase-admin/firestore";
import { rateLimit } from "@/lib/rate-limit";
import { decodeVerifiedImage } from "@/lib/image-validation";

export async function POST(request: Request) {
  const limited = rateLimit(request, { key: "try-on", limit: 8, windowMs: 60 * 60 * 1000 }); if (limited) return limited;
  const parsed = tryOnRequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: friendlyZodError(parsed.error) }, { status: 400 });
  if (!parsed.data.hasPhotoConsent) return NextResponse.json({ error: "Confirm permission to use this private photo for the try-on." }, { status: 400 });
  const { personImageBase64, personMimeType, productMimeType, tenantId, productId, sessionToken } = parsed.data;
  try { decodeVerifiedImage(personImageBase64, personMimeType); }
  catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Invalid image." }, { status: 400 }); }
  let requestedBy = "guest"; let ownerId = "system";
  if (sessionToken) {
    const session = await adminDb().collection("try_on_sessions").doc(sessionToken).get();
    const sessionData = session.data();
    if (!session.exists || sessionData?.status !== "open" || sessionData?.expiresAt?.toDate?.() <= new Date() || sessionData.tenantId !== tenantId || sessionData.productId !== productId) return NextResponse.json({ error: "This phone try-on link has expired. Scan a fresh code." }, { status: 410 });
    requestedBy = `phone:${sessionToken}`;
    ownerId = (await adminDb().collection("tenants").doc(tenantId).get()).data()?.ownerId ?? "system";
  } else {
    const actor = await requireActor(request); if (isResponse(actor)) return actor;
    requestedBy = actor.uid; ownerId = actor.uid;
  }
  const tenant = await requireTenantAccess(tenantId); if (isResponse(tenant)) return tenant;
  const productRecord = await adminDb().collection("tenants").doc(tenantId).collection("catalogue").doc(productId).get();
  if (!productRecord.exists || productRecord.data()?.status !== "published" || !productRecord.data()?.imagePath) return NextResponse.json({ error: "This dress is not available for live try-on." }, { status: 404 });
  const project = process.env.VERTEX_PROJECT_ID; const location = process.env.VERTEX_LOCATION || "us-central1";
  if (!project) return NextResponse.json({ error: "Vertex AI is not configured." }, { status: 503 });
  const runId = await recordAiRun({ tenantId, ownerId, kind: "virtual.try_on", model: "virtual-try-on-001", status: "started" });
  const jobRef = adminDb().collection("tenants").doc(tenantId).collection("tryOnJobs").doc();
  await jobRef.set({ productId, requestedBy, runId, status: "running", privacy: "input held in-memory only", createdAt: FieldValue.serverTimestamp() });
  try {
    const [storedProduct] = await adminStorage().bucket().file(productRecord.data()!.imagePath).download();
    const [metadata] = await adminStorage().bucket().file(productRecord.data()!.imagePath).getMetadata();
    const auth = new GoogleAuth({ scopes: ["https://www.googleapis.com/auth/cloud-platform"] });
    const client = await auth.getClient(); const token = await client.getAccessToken();
    const response = await fetch(`https://${location}-aiplatform.googleapis.com/v1/projects/${project}/locations/${location}/publishers/google/models/virtual-try-on-001:predict`, { method: "POST", headers: { authorization: `Bearer ${token.token}`, "content-type": "application/json" }, body: JSON.stringify({ instances: [{ prompt: "Create a faithful virtual try-on of the supplied garment on the supplied person. Preserve person identity, pose, and garment detail. Never alter body shape.", personImage: { image: { mimeType: personMimeType, bytesBase64Encoded: personImageBase64 } }, productImages: [{ image: { mimeType: metadata.contentType || productMimeType || "image/jpeg", bytesBase64Encoded: storedProduct.toString("base64") }, productImageConfig: { productDescription: "dress" } }] }], parameters: { sampleCount: 1 } }) });
    const body = await response.json();
    if (!response.ok) throw new Error(body.error?.message || "Vertex AI try-on request failed");
    // Never persist the customer photograph. The client receives the generated prediction and controls its local save/share choice.
    await jobRef.update({ status: "completed", finishedAt: FieldValue.serverTimestamp() });
    await adminDb().collection("ai_runs").doc(runId).update({ status: "succeeded", finishedAt: FieldValue.serverTimestamp() });
    return NextResponse.json({ jobId: jobRef.id, tenantId, output: body.predictions?.[0] ?? null });
  } catch (error) {
    await jobRef.update({ status: "failed", finishedAt: FieldValue.serverTimestamp() });
    await adminDb().collection("ai_runs").doc(runId).update({ status: "failed", detail: error instanceof Error ? error.message.slice(0, 300) : "Unknown Vertex error", finishedAt: FieldValue.serverTimestamp() });
    return NextResponse.json({ error: "Virtual try-on could not complete. Your photo was not stored." }, { status: 502 });
  }
}
