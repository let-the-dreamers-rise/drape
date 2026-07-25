import { NextResponse } from "next/server";
import { adminDb, adminStorage } from "@/lib/firebase-admin";
import { isResponse, requireTenantAccess } from "@/lib/server-auth";

export async function GET(_request: Request, context: RouteContext<"/api/public/shop/[shop]/items/[itemId]/image">) {
  const { shop, itemId } = await context.params;
  const access = await requireTenantAccess(shop); if (isResponse(access)) return access;
  const item = await adminDb().collection("tenants").doc(shop).collection("catalogue").doc(itemId).get();
  if (!item.exists || item.data()?.status !== "published" || !item.data()?.imagePath) return NextResponse.json({ error: "Catalogue image not found." }, { status: 404 });
  const file = adminStorage().bucket().file(item.data()!.imagePath);
  const [[bytes], [metadata]] = await Promise.all([file.download(), file.getMetadata()]);
  return new NextResponse(new Uint8Array(bytes).buffer, { headers: { "content-type": metadata.contentType ?? "image/jpeg", "cache-control": "public, max-age=86400, stale-while-revalidate=604800" } });
}
