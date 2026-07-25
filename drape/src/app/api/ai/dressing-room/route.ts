import { GoogleGenAI } from "@google/genai";
import { FieldValue } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { dressingRoomRequestSchema, friendlyZodError } from "@/domain/validation";
import { adminDb } from "@/lib/firebase-admin";
import { recordAiRun } from "@/lib/server-data";
import { isResponse, requireTenantAccess } from "@/lib/server-auth";
import { rateLimit } from "@/lib/rate-limit";

const responseSchema = { type: "object", properties: { photo_preflight: { type: "object", properties: { ready: { type: "boolean" }, guidance: { type: "string" }, visual_cues: { type: "array", items: { type: "string" }, maxItems: 3 } }, required: ["ready", "guidance", "visual_cues"] }, looks: { type: "array", minItems: 2, maxItems: 2, items: { type: "object", properties: { title: { type: "string" }, direction: { type: "string" }, product_ids: { type: "array", minItems: 1, maxItems: 4, items: { type: "string" } }, note: { type: "string" } }, required: ["title", "direction", "product_ids", "note"] } } }, required: ["photo_preflight", "looks"] };

export async function POST(request: Request) {
  const limited = rateLimit(request, { key: "ai-dressing-room", limit: 10, windowMs: 60 * 60 * 1000 }); if (limited) return limited;
  const parsed = dressingRoomRequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: friendlyZodError(parsed.error) }, { status: 400 });
  if (!process.env.GEMINI_API_KEY) return NextResponse.json({ error: "The Drape stylist is not configured." }, { status: 503 });
  const access = await requireTenantAccess(parsed.data.tenantId); if (isResponse(access)) return access;
  const tenant = await adminDb().collection("tenants").doc(parsed.data.tenantId).get();
  if (!tenant.exists) return NextResponse.json({ error: "This boutique is not ready for the dressing room yet." }, { status: 404 });
  const catalogue = await tenant.ref.collection("catalogue").where("status", "==", "published").limit(30).get();
  if (catalogue.size < 2) return NextResponse.json({ error: "Publish at least two dresses to open this boutique’s style clash." }, { status: 409 });
  const products = catalogue.docs.map(doc => ({ id: doc.id, title: doc.data().title, category: doc.data().category, color: doc.data().color, material: doc.data().material, priceCents: doc.data().priceCents ?? null }));
  const runId = await recordAiRun({ tenantId: parsed.data.tenantId, ownerId: tenant.data()?.ownerId ?? "system", kind: "dressing_room.style_clash", model: "gemini-3.5-flash", status: "started" });
  try {
    const prompt = `You are Drape’s visual fashion stylist. Create two clearly contrasting, equally appealing style directions for occasion ${parsed.data.occasion}. Recommend only products from this published catalogue: ${JSON.stringify(products)}. Inspect the consented private photo only for: whether it is framed well enough for a full-length try-on, visible colour palette, lighting, and overall styling formality. Never infer or mention identity, attractiveness, age, body shape, size, ethnicity, health, gender, or personality. Never make sizing or fit claims. The two directions must not use the same first product. Each direction gets 2 to 4 valid product IDs where possible, ordered by strength.`;
    const input = [{ type: "text" as const, text: prompt }, { type: "image" as const, data: parsed.data.privatePhotoBase64, mime_type: parsed.data.privatePhotoMimeType }];
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    const result = await ai.interactions.create({ model: "gemini-3.5-flash", input, response_format: { type: "text", mime_type: "application/json", schema: responseSchema } });
    if (!result.output_text) throw new Error("Gemini returned no dressing-room response");
    const output = JSON.parse(result.output_text);
    const ids = new Set(products.map(product => product.id));
    output.looks = output.looks.map((look: { product_ids: string[] }) => ({ ...look, product_ids: look.product_ids.filter(id => ids.has(id)) })).filter((look: { product_ids: string[] }) => look.product_ids.length);
    if (output.looks.length < 2) throw new Error("Gemini did not return two available style directions");
    await adminDb().collection("ai_runs").doc(runId).update({ status: "succeeded", finishedAt: FieldValue.serverTimestamp(), privatePhotoProcessed: true, lookCount: output.looks.length });
    return NextResponse.json({ runId, ...output });
  } catch (error) {
    await adminDb().collection("ai_runs").doc(runId).update({ status: "failed", detail: error instanceof Error ? error.message.slice(0, 300) : "Unknown dressing-room error", finishedAt: FieldValue.serverTimestamp() });
    return NextResponse.json({ error: "The styling room needs a moment. Please try again." }, { status: 502 });
  }
}
