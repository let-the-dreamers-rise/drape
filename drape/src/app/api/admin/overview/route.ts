import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase-admin";
import { isPlatformAdmin, isResponse, requireActor } from "@/lib/server-auth";

export async function GET(request: Request) {
  const actor = await requireActor(request); if (isResponse(actor)) return actor;
  if (!isPlatformAdmin(actor)) return NextResponse.json({ error: "Platform admin access required." }, { status: 403 });
  const [tenants, upi, runs] = await Promise.all([adminDb().collection("tenants").orderBy("createdAt", "desc").limit(100).get(), adminDb().collection("upi_submissions").orderBy("createdAt", "desc").limit(100).get(), adminDb().collection("ai_runs").orderBy("createdAt", "desc").limit(30).get()]);
  return NextResponse.json({ tenants: tenants.docs.map(doc => ({ id: doc.id, ...doc.data() })), upi: upi.docs.map(doc => ({ id: doc.id, ...doc.data() })), aiRuns: runs.docs.map(doc => ({ id: doc.id, ...doc.data() })) });
}
