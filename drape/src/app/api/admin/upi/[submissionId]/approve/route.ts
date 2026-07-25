import { NextResponse } from "next/server";
import { isPlatformAdmin, isResponse, requireActor } from "@/lib/server-auth";
import { approveUpiSubmission } from "@/lib/server-data";

export async function POST(request: Request, context: RouteContext<"/api/admin/upi/[submissionId]/approve">) {
  const actor = await requireActor(request); if (isResponse(actor)) return actor;
  if (!isPlatformAdmin(actor)) return NextResponse.json({ error: "Platform admin access required." }, { status: 403 });
  const { submissionId } = await context.params;
  try {
    const entitlement = await approveUpiSubmission(submissionId, actor);
    return NextResponse.json({ ok: true, entitlement });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not approve this UPI payment.";
    return NextResponse.json({ error: message }, { status: message.includes("not found") ? 404 : 409 });
  }
}
