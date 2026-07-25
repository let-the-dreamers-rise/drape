import { NextResponse } from "next/server";
import { bootstrapSchema, friendlyZodError } from "@/domain/validation";
import { isResponse, requireActor } from "@/lib/server-auth";
import { createTenantForActor } from "@/lib/server-data";
import { rateLimit } from "@/lib/rate-limit";

function toSlug(input: string) {
  return input.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 70);
}

export async function POST(request: Request) {
  const limited = rateLimit(request, { key: "tenant-bootstrap", limit: 5, windowMs: 60 * 60 * 1000 }); if (limited) return limited;
  const actor = await requireActor(request); if (isResponse(actor)) return actor;
  const parsed = bootstrapSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: friendlyZodError(parsed.error) }, { status: 400 });
  const slug = parsed.data.requestedSlug ?? toSlug(parsed.data.shopName);
  try {
    const tenant = await createTenantForActor(actor, parsed.data.shopName, slug);
    return NextResponse.json({ tenant });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not create boutique." }, { status: 409 });
  }
}
