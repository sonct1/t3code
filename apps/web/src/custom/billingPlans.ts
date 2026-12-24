export type BillingCycle = "monthly" | "yearly" | "custom";
export type BillingStatus = "active" | "canceled";

export interface BillingPlan {
  id: string;
  provider: string;
  providerLabel?: string;
  accountLabel?: string;
  planName: string;
  startDate: string; // YYYY-MM-DD
  nextRenewalDate: string; // YYYY-MM-DD
  cycle: BillingCycle;
  cycleDays?: number;
  price?: number;
  currency?: string;
  paymentCard?: string;
  remindDaysBefore: number;
  status: BillingStatus;
  billingUrl?: string;
  notes?: string;
  updatedAt?: string;
}

export const DEFAULT_BILLING_URLS: Readonly<Record<string, string>> = {
  codex: "https://chatgpt.com/#settings/Subscription",
  claude: "https://claude.ai/settings/billing",
  claudeAgent: "https://claude.ai/settings/billing",
  cursor: "https://www.cursor.com/settings",
  antigravity: "https://one.google.com/settings",
  gemini: "https://one.google.com/settings",
};

export const PROVIDER_PRESETS: ReadonlyArray<{ id: string; label: string; defaultPlan: string }> = [
  { id: "codex", label: "Codex", defaultPlan: "ChatGPT Plus" },
  { id: "antigravity", label: "Antigravity", defaultPlan: "Google AI Pro" },
  { id: "claude", label: "Claude", defaultPlan: "Claude Pro" },
  { id: "cursor", label: "Cursor", defaultPlan: "Cursor Pro" },
  { id: "gemini", label: "Gemini", defaultPlan: "Google AI Pro" },
  { id: "custom", label: "Custom", defaultPlan: "Subscription" },
];

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;

export function sanitizePlanId(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);
  if (cleaned && /^[a-z0-9_-]/.test(cleaned)) return cleaned;
  return `plan-${Date.now().toString(36)}`;
}

export function todayIsoDate(now = Date.now()): string {
  const d = new Date(now);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function parseLocalDate(iso: string): Date | null {
  if (!DATE_RE.test(iso)) return null;
  const [yStr, mStr, dStr] = iso.split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  const dt = new Date(y, m - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
  return dt;
}

export function formatLocalIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function addMonthsLocal(date: Date, months: number): Date {
  const targetYear = date.getFullYear() + Math.floor((date.getMonth() + months) / 12);
  const targetMonth = (((date.getMonth() + months) % 12) + 12) % 12;
  const lastDay = new Date(targetYear, targetMonth + 1, 0).getDate();
  return new Date(targetYear, targetMonth, Math.min(date.getDate(), lastDay));
}

export function isValidHttpUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || /\s/.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    return (parsed.protocol === "http:" || parsed.protocol === "https:") && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

export function uniquePlanId(base: string, existingIds: ReadonlySet<string>): string {
  const slug = sanitizePlanId(base);
  if (!existingIds.has(slug)) return slug;
  for (let n = 2; n < 1000; n += 1) {
    const suffix = `-${n}`;
    const candidate = `${slug.slice(0, 120 - suffix.length)}${suffix}`;
    if (!existingIds.has(candidate)) return candidate;
  }
  return sanitizePlanId(`${slug.slice(0, 100)}-${Date.now().toString(36)}`);
}

export function stepRenewalDate(
  anchor: Date,
  cycle: BillingCycle,
  cycleDays?: number,
  steps = 1,
): Date {
  if (cycle === "yearly") return addMonthsLocal(anchor, 12 * steps);
  if (cycle === "custom") {
    const days = Math.max(1, Math.min(3650, Math.round(cycleDays ?? 30)));
    return new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() + days * steps);
  }
  return addMonthsLocal(anchor, steps);
}

export function computeNextRenewalDate(
  startIso: string,
  cycle: BillingCycle,
  cycleDays?: number,
  now = Date.now(),
): string {
  const anchor = parseLocalDate(startIso);
  if (!anchor) return todayIsoDate(now);
  const ref = parseLocalDate(todayIsoDate(now)) ?? new Date(now);
  let k = 1;
  let candidate = stepRenewalDate(anchor, cycle, cycleDays, k);
  while (candidate.getTime() < ref.getTime() && k < 600) {
    k += 1;
    candidate = stepRenewalDate(anchor, cycle, cycleDays, k);
  }
  return formatLocalIso(candidate);
}

export function effectiveRenewalDate(plan: BillingPlan, now = Date.now()): string {
  if (plan.status !== "active") return plan.nextRenewalDate;
  const anchor = parseLocalDate(plan.nextRenewalDate);
  const ref = parseLocalDate(todayIsoDate(now));
  if (!anchor || !ref) return plan.nextRenewalDate;
  if (anchor.getTime() >= ref.getTime()) return formatLocalIso(anchor);
  let k = 1;
  let candidate = stepRenewalDate(anchor, plan.cycle, plan.cycleDays, k);
  while (candidate.getTime() < ref.getTime() && k < 600) {
    k += 1;
    candidate = stepRenewalDate(anchor, plan.cycle, plan.cycleDays, k);
  }
  return formatLocalIso(candidate);
}

export function daysUntilIso(iso: string, now = Date.now()): number {
  const target = parseLocalDate(iso);
  const ref = parseLocalDate(todayIsoDate(now));
  if (!target || !ref) return 0;
  return Math.round((target.getTime() - ref.getTime()) / DAY_MS);
}

export function cycleProgressPercent(plan: BillingPlan, now = Date.now()): number {
  const endIso = effectiveRenewalDate(plan, now);
  const end = parseLocalDate(endIso);
  const ref = parseLocalDate(todayIsoDate(now));
  if (!end || !ref) return 0;
  const start = stepRenewalDate(end, plan.cycle, plan.cycleDays, -1);
  const total = Math.max(DAY_MS, end.getTime() - start.getTime());
  const elapsed = ref.getTime() - start.getTime();
  return Math.max(0, Math.min(100, Math.round((elapsed / total) * 100)));
}

export function isPlanRenewingSoon(plan: BillingPlan, now = Date.now()): boolean {
  if (plan.status !== "active") return false;
  const days = daysUntilIso(effectiveRenewalDate(plan, now), now);
  return days <= plan.remindDaysBefore;
}

export function countRenewingSoon(plans: readonly BillingPlan[], now = Date.now()): number {
  let count = 0;
  for (const plan of plans) {
    if (isPlanRenewingSoon(plan, now)) count += 1;
  }
  return count;
}

export function formatShortDate(iso: string): string {
  const d = parseLocalDate(iso);
  if (!d) return iso;
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function formatFullDate(iso: string): string {
  const d = parseLocalDate(iso);
  if (!d) return iso;
  return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

export function normalizeBillingPlan(raw: Partial<BillingPlan>): BillingPlan | null {
  if (!raw || typeof raw !== "object") return null;
  const provider = typeof raw.provider === "string" ? raw.provider.trim() : "";
  const planName = typeof raw.planName === "string" ? raw.planName.trim() : "";
  if (!provider || !planName) return null;

  const id = sanitizePlanId(typeof raw.id === "string" && raw.id.trim() ? raw.id : `${provider}-${planName}`);
  const cycle: BillingCycle =
    raw.cycle === "yearly" || raw.cycle === "custom" ? raw.cycle : "monthly";
  const status: BillingStatus = raw.status === "canceled" ? "canceled" : "active";
  const startDate =
    typeof raw.startDate === "string" && parseLocalDate(raw.startDate)
      ? raw.startDate
      : todayIsoDate();
  const cycleDays =
    cycle === "custom"
      ? Math.max(1, Math.min(3650, Math.round(Number(raw.cycleDays) || 30)))
      : undefined;
  const nextRenewalDate =
    typeof raw.nextRenewalDate === "string" && parseLocalDate(raw.nextRenewalDate)
      ? raw.nextRenewalDate
      : computeNextRenewalDate(startDate, cycle, cycleDays);
  const remindDaysBefore = Math.max(
    0,
    Math.min(90, Number.isFinite(Number(raw.remindDaysBefore)) ? Math.round(Number(raw.remindDaysBefore)) : 5),
  );

  const plan: BillingPlan = {
    id,
    provider,
    planName,
    startDate,
    nextRenewalDate,
    cycle,
    remindDaysBefore,
    status,
  };
  if (cycleDays !== undefined) plan.cycleDays = cycleDays;
  if (typeof raw.providerLabel === "string" && raw.providerLabel.trim()) {
    plan.providerLabel = raw.providerLabel.trim();
  }
  if (typeof raw.accountLabel === "string" && raw.accountLabel.trim()) {
    plan.accountLabel = raw.accountLabel.trim();
  }
  if (typeof raw.paymentCard === "string" && raw.paymentCard.trim()) {
    plan.paymentCard = raw.paymentCard.trim();
  }
  if (typeof raw.price === "number" && Number.isFinite(raw.price) && raw.price >= 0) {
    plan.price = Math.round(raw.price * 100) / 100;
    plan.currency =
      typeof raw.currency === "string" && raw.currency.trim()
        ? raw.currency.trim().toUpperCase().slice(0, 8)
        : "USD";
  } else if (typeof raw.currency === "string" && raw.currency.trim()) {
    plan.currency = raw.currency.trim().toUpperCase().slice(0, 8);
  }
  if (typeof raw.billingUrl === "string" && isValidHttpUrl(raw.billingUrl)) {
    plan.billingUrl = raw.billingUrl.trim();
  }
  if (typeof raw.notes === "string" && raw.notes.trim()) {
    plan.notes = raw.notes.trim();
  }
  if (typeof raw.updatedAt === "string" && raw.updatedAt.trim()) {
    plan.updatedAt = raw.updatedAt.trim();
  }
  return plan;
}

export function normalizeBillingPlans(items: readonly Partial<BillingPlan>[]): BillingPlan[] {
  const byId = new Map<string, BillingPlan>();
  for (const item of items) {
    const norm = normalizeBillingPlan(item);
    if (norm) byId.set(norm.id, norm);
  }
  return [...byId.values()].sort((a, b) => a.id.localeCompare(b.id));
}

export function exportBillingPlansJson(plans: readonly BillingPlan[]): string {
  return JSON.stringify({ version: 1, plans }, null, 2);
}

export function parseBillingPlansJson(text: string): BillingPlan[] {
  const parsed = JSON.parse(text) as unknown;
  const list = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === "object" && Array.isArray((parsed as { plans?: unknown }).plans)
      ? (parsed as { plans: unknown[] }).plans
      : null;
  if (!list) throw new Error("Expected a JSON array or { plans: [...] }");
  return normalizeBillingPlans(list as Partial<BillingPlan>[]);
}

export function normalizeBillingProviderKey(raw: string): string {
  const cleaned = raw.trim().replace(/^pool:/i, "").toLowerCase();
  if (cleaned === "claudeagent") return "claude";
  return cleaned;
}

export function findMatchingBillingPlan(
  plans: readonly BillingPlan[],
  providerIdOrDriver: string | undefined,
  accountLabel?: string | null,
  providerLabel?: string | null,
): BillingPlan | null {
  if (!providerIdOrDriver) return null;
  const provKey = normalizeBillingProviderKey(providerIdOrDriver);
  const provLabelKey = providerLabel?.trim().toLowerCase() ?? "";
  const candidates = plans.filter((p) => {
    const pKey = normalizeBillingProviderKey(p.provider);
    if (pKey === provKey) return true;
    return (
      Boolean(provLabelKey) &&
      (p.providerLabel?.trim().toLowerCase() === provLabelKey || pKey === provLabelKey)
    );
  });
  if (candidates.length === 0) return null;

  const acctKey = accountLabel?.trim().toLowerCase() ?? "";
  const isGenericAcct = !acctKey || acctKey === provLabelKey || acctKey === provKey;

  if (!isGenericAcct) {
    const exact = candidates.find((p) => (p.accountLabel ?? "").trim().toLowerCase() === acctKey);
    if (exact) return exact;
    return candidates.find((p) => !(p.accountLabel ?? "").trim()) ?? null;
  }

  const unscoped = candidates.find((p) => !(p.accountLabel ?? "").trim());
  if (unscoped) return unscoped;
  if (candidates.length === 1) return candidates[0] ?? null;
  return null;
}
