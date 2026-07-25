import { NextResponse } from "next/server";
import { z } from "zod";
import { isPlatformAdmin, isResponse, requireActor } from "@/lib/server-auth";
import { rejectUpiSubmission } from "@/lib/server-data";

const rejectSchema = z.object({ reason: z.string().trim().min(3).max(180).default("Payment proof could not be verified.") });

export async function POST(request: Request, context: RouteContext<"/api/admin/upi/[submissionId]/reject">) {
  const actor = await requireActor(request); if (isResponse(actor)) return actor;
  if (!isPlatformAdmin(actor)) return NextResponse.json({ error: "Platform admin access required." }, { status: 403 });
  const parsed = rejectSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "A rejection reason is required." }, { status: 400 });
  const { submissionId } = await context.params;
  try {
    await rejectUpiSubmission(submissionId, actor, parsed.data.reason);
    return NextResponse.json({ ok: true, status: "rejected" });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not reject this UPI payment.";
    return NextResponse.json({ error: message }, { status: message.includes("not found") ? 404 : 409 });
  }
}
