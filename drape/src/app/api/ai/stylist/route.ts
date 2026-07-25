import { GoogleGenAI } from "@google/genai";
import { NextResponse } from "next/server";
import { stylistRequestSchema, friendlyZodError } from "@/domain/validation";
import { adminDb } from "@/lib/firebase-admin";
import { recordAiRun } from "@/lib/server-data";
import { FieldValue } from "firebase-admin/firestore";
import { isResponse, requireTenantAccess } from "@/lib/server-auth";
import { rateLimit } from "@/lib/rate-limit";

const responseSchema = { type: "object", properties: { headline: { type: "string" }, edit_note: { type: "string" }, photo_note: { type: "string" }, recommendations: { type: "array", minItems: 1, maxItems: 3, items: { type: "object", properties: { product_id: { type: "string" }, why: { type: "string" }, styling_tip: { type: "string" } }, required: ["product_id", "why", "styling_tip"] } } }, required: ["headline", "edit_note", "photo_note", "recommendations"] };

export async function POST(request: Request) {
  const limited = rateLimit(request, { key: "ai-stylist", limit: 20, windowMs: 60 * 60 * 1000 }); if (limited) return limited;
  const parsed = stylistRequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: friendlyZodError(parsed.error) }, { status: 400 });
  if (!process.env.GEMINI_API_KEY) return NextResponse.json({ error: "The Drape stylist is not configured." }, { status: 503 });
  const access = await requireTenantAccess(parsed.data.tenantId); if (isResponse(access)) return access;
  const tenant = await adminDb().collection("tenants").doc(parsed.data.tenantId).get();
  if (!tenant.exists) return NextResponse.json({ error: "This boutique is not ready for styling recommendations yet." }, { status: 404 });
  const catalogue = await tenant.ref.collection("catalogue").where("status", "==", "published").limit(30).get();
  if (catalogue.empty) return NextResponse.json({ error: "This boutique has not published dresses for the stylist yet." }, { status: 409 });
  const products = catalogue.docs.map(doc => ({ id: doc.id, title: doc.data().title, category: doc.data().category, color: doc.data().color, material: doc.data().material, priceCents: doc.data().priceCents ?? null }));
  const runId = await recordAiRun({ tenantId: parsed.data.tenantId, ownerId: tenant.data()?.ownerId ?? "system", kind: "stylist.recommendation", model: "gemini-3.5-flash", status: "started" });
  try {
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    const subject = parsed.data.shopperMode === "gift" ? "the gift recipient" : "the shopper";
    const prompt = `You are Drape, a thoughtful fashion stylist for an independent boutique. Recommend only from this published catalogue. Occasion: ${parsed.data.occasion}. Customer preference: ${parsed.data.preference || "none"}. Catalogue: ${JSON.stringify(products)}. A private photo may be provided for ${subject}. Use it only to identify visible outfit palette, overall formality and styling mood. Never infer or mention identity, attractiveness, age, body shape, size, ethnicity, health, gender, or personality. Never make fit claims or invent garment properties. Give practical, confidence-building recommendations, including a short photo_note that says what styling cue you used without describing the person.`;
    const input = parsed.data.privatePhotoBase64 ? [{ type: "text" as const, text: prompt }, { type: "image" as const, data: parsed.data.privatePhotoBase64, mime_type: parsed.data.privatePhotoMimeType! }] : [{ type: "text" as const, text: prompt }];
    const result = await ai.interactions.create({ model: "gemini-3.5-flash", input, response_format: { type: "text", mime_type: "application/json", schema: responseSchema } });
    if (!result.output_text) throw new Error("Gemini returned no stylist response");
    const output = JSON.parse(result.output_text);
    const validIds = new Set(products.map(product => product.id));
    output.recommendations = output.recommendations.filter((item: { product_id: string }) => validIds.has(item.product_id));
    if (!output.recommendations.length) throw new Error("Gemini recommended an unavailable dress");
    await adminDb().collection("ai_runs").doc(runId).update({ status: "succeeded", finishedAt: FieldValue.serverTimestamp(), recommendationCount: output.recommendations.length, shopperMode: parsed.data.shopperMode, privatePhotoProcessed: Boolean(parsed.data.privatePhotoBase64) });
    return NextResponse.json({ runId, ...output });
  } catch (error) {
    await adminDb().collection("ai_runs").doc(runId).update({ status: "failed", detail: error instanceof Error ? error.message.slice(0, 300) : "Unknown stylist error", finishedAt: FieldValue.serverTimestamp() });
    return NextResponse.json({ error: "Your stylist needs a moment. Please try again." }, { status: 502 });
  }
}
