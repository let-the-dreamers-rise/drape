import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase-admin";
import { isResponse, requireTenantAccess } from "@/lib/server-auth";

export async function GET(_request: Request, context: RouteContext<"/api/public/shop/[shop]">) {
  const { shop } = await context.params;
  const access = await requireTenantAccess(shop); if (isResponse(access)) return access;
  const tenant = await adminDb().collection("tenants").doc(shop).get();
  if (!tenant.exists || tenant.data()?.visibility === "disabled") return NextResponse.json({ error: "Boutique not found." }, { status: 404 });
  const catalogue = await tenant.ref.collection("catalogue").where("status", "==", "published").limit(40).get();
  return NextResponse.json({ shop: { slug: shop, name: tenant.data()?.name }, dresses: catalogue.docs.map(doc => ({ id: doc.id, ...doc.data() })) });
}
