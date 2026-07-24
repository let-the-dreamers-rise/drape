export const TRIAL_DAYS = 2;
export const MONTH_MS = 30 * 24 * 60 * 60 * 1000;

export type AccessState = "trial" | "active" | "paused" | "expired" | "pending_upi";

export type Entitlement = {
  state: AccessState;
  trialEndsAt: string;
  accessEndsAt: string | null;
  source: "trial" | "paypal" | "upi" | "admin";
};

export function createTrial(now = new Date()): Entitlement {
  return {
    state: "trial",
    trialEndsAt: new Date(now.getTime() + TRIAL_DAYS * 24 * 60 * 60 * 1000).toISOString(),
    accessEndsAt: null,
    source: "trial",
  };
}

export function addMonth(current: Entitlement | null, source: Entitlement["source"], now = new Date()): Entitlement {
  const currentEnd = current?.accessEndsAt ? new Date(current.accessEndsAt).getTime() : 0;
  const start = Math.max(now.getTime(), currentEnd);
  return {
    state: "active",
    trialEndsAt: current?.trialEndsAt ?? now.toISOString(),
    accessEndsAt: new Date(start + MONTH_MS).toISOString(),
    source,
  };
}

export function accessFor(entitlement: Entitlement, now = new Date()): AccessState {
  if (entitlement.state === "paused" || entitlement.state === "pending_upi") return entitlement.state;
  if (entitlement.accessEndsAt && new Date(entitlement.accessEndsAt).getTime() > now.getTime()) return "active";
  if (new Date(entitlement.trialEndsAt).getTime() > now.getTime()) return "trial";
  return "expired";
}
