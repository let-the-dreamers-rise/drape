export function envList(name: string, fallback: string[] = []) {
  const raw = process.env[name];
  if (!raw) return fallback;
  return raw.split(",").map(value => value.trim().toLowerCase()).filter(Boolean);
}

export function envNumber(name: string, fallback: number) {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

export function platformAdminEmails() {
  return envList("PLATFORM_ADMIN_EMAILS", [process.env.PLATFORM_ADMIN_EMAIL || "veddixit195@gmail.com"]);
}

export function paymentConfig() {
  return {
    monthlyPriceInr: envNumber("DRAPE_MONTHLY_PRICE_INR", 1000),
    upiPayeeId: process.env.DRAPE_UPI_PAYEE_ID || "drape@upi",
    upiPayeeName: process.env.DRAPE_UPI_PAYEE_NAME || "Drape",
  };
}

export function allowDemoFallback() {
  return process.env.NEXT_PUBLIC_ALLOW_DEMO_FALLBACK === "true" || process.env.NODE_ENV !== "production";
}
