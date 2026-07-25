import { NextResponse } from "next/server";

type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();

function clientIp(request: Request) {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    || request.headers.get("x-real-ip")
    || "unknown";
}

export function rateLimit(request: Request, input: { key: string; limit: number; windowMs: number }) {
  const now = Date.now();
  const bucketKey = `${input.key}:${clientIp(request)}`;
  const current = buckets.get(bucketKey);
  if (!current || current.resetAt <= now) {
    buckets.set(bucketKey, { count: 1, resetAt: now + input.windowMs });
    return null;
  }
  current.count += 1;
  if (current.count <= input.limit) return null;
  const retryAfter = Math.ceil((current.resetAt - now) / 1000);
  return NextResponse.json({ error: "Too many requests. Please try again shortly." }, { status: 429, headers: { "retry-after": String(retryAfter) } });
}
