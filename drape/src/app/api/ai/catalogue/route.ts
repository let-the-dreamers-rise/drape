import { GoogleGenAI } from "@google/genai";
import { NextResponse } from "next/server";
import { catalogueRequestSchema, friendlyZodError } from "@/domain/validation";
import { isResponse, requireActor, requireTenantAccess, requireTenantMember } from "@/lib/server-auth";
import { adminDb, adminStorage } from "@/lib/firebase-admin";
import { recordAiRun } from "@/lib/server-data";
import { FieldValue } from "firebase-admin/firestore";
import { rateLimit } from "@/lib/rate-limit";
import { decodeVerifiedImage } from "@/lib/image-validation";

const catalogueSchema = { type: "object", properties: { title: { type: "string" }, category: { type: "string" }, color: { type: "string" }, material: { type: "string" }, selling_points: { type: "array", items: { type: "string" } }, reel_script: { type: "string" } }, required: ["title", "category", "color", "material", "selling_points", "reel_script"] };

export async function POST(request: Request) {
  const limited = rateLimit(request, { key: "ai-catalogue", limit: 12, windowMs: 60 * 60 * 1000 }); if (limited) return limited;
  const actor = await requireActor(request); if (isResponse(actor)) return actor;
  const parsed = catalogueRequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: friendlyZodError(parsed.error) }, { status: 400 });
  const { imageBase64, mimeType, tenantId, priceCents } = parsed.data;
  let image: Buffer;
  try { image = decodeVerifiedImage(imageBase64, mimeType); }
  catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Invalid image." }, { status: 400 }); }
  const membership = await requireTenantMember(actor, tenantId); if (isResponse(membership)) return membership;
  const access = await requireTenantAccess(tenantId); if (isResponse(access)) return access;
  if (!process.env.GEMINI_API_KEY) return NextResponse.json({ error: "Gemini catalogue intelligence is not configured." }, { status: 503 });
  const runId = await recordAiRun({ tenantId, ownerId: actor.uid, kind: "catalogue.ingestion", model: "gemini-3.5-flash", status: "started" });
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  try {
    const result = await ai.interactions.create({ model: "gemini-3.5-flash", input: [{ type: "text", text: "You operate a small fashion boutique. Analyse this one catalogue image and create only factual product metadata plus a concise, tasteful 12-second vertical reel script. Do not invent price, fit, origin, availability, or claims you cannot observe." }, { type: "image", data: imageBase64, mime_type: mimeType }], response_format: { type: "text", mime_type: "application/json", schema: catalogueSchema } });
    if (!result.output_text) throw new Error("Gemini returned no structured output");
    const output = JSON.parse(result.output_text);
    const itemRef = adminDb().collection("tenants").doc(tenantId).collection("catalogue").doc();
    const imagePath = `tenants/${tenantId}/catalogue/${itemRef.id}/source`;
    await adminStorage().bucket().file(imagePath).save(image, { resumable: false, metadata: { contentType: mimeType, cacheControl: "public,max-age=86400" } });
    await itemRef.set({ ...output, priceCents: priceCents ?? null, imagePath, status: "draft", createdBy: actor.uid, aiRunId: runId, createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() });
    await adminDb().collection("ai_runs").doc(runId).update({ status: "succeeded", itemId: itemRef.id, finishedAt: FieldValue.serverTimestamp() });
    return NextResponse.json({ item: { id: itemRef.id, ...output, priceCents: priceCents ?? null, status: "draft" }, run: { id: runId, provider: "Gemini", model: "gemini-3.5-flash", tenant: tenantId } });
  } catch (error) {
    await adminDb().collection("ai_runs").doc(runId).update({ status: "failed", detail: error instanceof Error ? error.message.slice(0, 300) : "Unknown model error", finishedAt: FieldValue.serverTimestamp() });
    return NextResponse.json({ error: "Catalogue intelligence could not process this image." }, { status: 502 });
  }
}
