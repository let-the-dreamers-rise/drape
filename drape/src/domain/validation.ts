import { z } from "zod";

const base64 = z.string().min(32).max(14_000_000).regex(/^[A-Za-z0-9+/=\r\n]+$/, "Image must be base64 encoded");
const imageMime = z.enum(["image/jpeg", "image/png", "image/webp"]);

export const catalogueRequestSchema = z.object({
  imageBase64: base64,
  mimeType: imageMime.default("image/jpeg"),
  tenantId: z.string().min(3).max(80).regex(/^[a-z0-9-]+$/),
  priceCents: z.number().int().min(0).max(10_000_000).optional(),
});

export const tryOnRequestSchema = z.object({
  tenantId: z.string().min(3).max(80).regex(/^[a-z0-9-]+$/),
  productId: z.string().min(3).max(120),
  personImageBase64: base64,
  productImageBase64: base64.optional(),
  personMimeType: imageMime.default("image/jpeg"),
  productMimeType: imageMime.optional(),
  sessionToken: z.string().uuid().optional(),
  hasPhotoConsent: z.boolean().default(false),
});

export const upiSubmissionSchema = z.object({
  tenantId: z.string().min(3).max(80).regex(/^[a-z0-9-]+$/),
  transactionId: z.string().trim().min(6).max(120).regex(/^[A-Za-z0-9._/-]+$/),
  amountInr: z.number().int().positive().max(100_000),
  payerName: z.string().trim().min(2).max(80),
});

export const stylistRequestSchema = z.object({
  tenantId: z.string().min(3).max(80).regex(/^[a-z0-9-]+$/),
  occasion: z.enum(["date_night", "wedding_guest", "work_event", "evening", "weekend"]),
  preference: z.string().trim().max(180).optional(),
  shopperMode: z.enum(["self", "gift"]).default("self"),
  privatePhotoBase64: base64.optional(),
  privatePhotoMimeType: imageMime.optional(),
  hasPhotoConsent: z.boolean().default(false),
}).superRefine((value, context) => {
  if (value.privatePhotoBase64 && !value.hasPhotoConsent) context.addIssue({ code: "custom", message: "Confirm permission to analyse this private photo." });
  if (value.privatePhotoBase64 && !value.privatePhotoMimeType) context.addIssue({ code: "custom", message: "A private-photo type is required." });
});

export const dressingRoomRequestSchema = z.object({
  tenantId: z.string().min(3).max(80).regex(/^[a-z0-9-]+$/),
  privatePhotoBase64: base64,
  privatePhotoMimeType: imageMime,
  hasPhotoConsent: z.literal(true),
  occasion: z.enum(["date_night", "wedding_guest", "work_event", "evening", "weekend"]).default("evening"),
}).superRefine((value, context) => {
  if (!value.hasPhotoConsent) context.addIssue({ code: "custom", message: "Confirm permission to analyse this private photo." });
});

export const tryOnSessionSchema = z.object({ tenantId: z.string().min(3).max(80).regex(/^[a-z0-9-]+$/), productId: z.string().min(3).max(120) });

export const bootstrapSchema = z.object({
  shopName: z.string().trim().min(2).max(80),
  requestedSlug: z.string().trim().min(3).max(80).regex(/^[a-z0-9-]+$/).optional(),
});

export function friendlyZodError(error: z.ZodError) {
  return error.issues[0]?.message ?? "Invalid request";
}
