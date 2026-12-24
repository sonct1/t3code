import { useAtomValue } from "@effect/atom-react";
import type { EnvironmentId, UsageProviderKind } from "@t3tools/contracts";
import { collectLimitAccounts } from "@t3tools/shared/usageLimits";
import {
  CreditCardIcon,
  DownloadIcon,
  ExternalLinkIcon,
  PencilIcon,
  PlusIcon,
  RotateCcwIcon,
  Trash2Icon,
  UploadIcon,
  XIcon,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { Button } from "../components/ui/button";
import { PROVIDER_PRESENTATION } from "../components/usage/usageProviders";
import { cn } from "../lib/utils";
import { environmentPresentations } from "../state/presentation";
import {
  computeNextRenewalDate,
  countRenewingSoon,
  cycleProgressPercent,
  daysUntilIso,
  DEFAULT_BILLING_URLS,
  effectiveRenewalDate,
  exportBillingPlansJson,
  formatFullDate,
  formatShortDate,
  isPlanRenewingSoon,
  isValidHttpUrl,
  normalizeBillingPlans,
  parseBillingPlansJson,
  PROVIDER_PRESETS,
  todayIsoDate,
  uniquePlanId,
  type BillingCycle,
  type BillingPlan,
  type BillingStatus,
} from "./billingPlans";
import { useBillingPlansStore, useBillingSyncStatus } from "./useBillingPlanSync";

type FilterKind = "all" | "soon" | "active" | "canceled";

interface DetectedAccount {
  key: string;
  provider: string;
  providerLabel: string;
  accountLabel: string;
  planName: string;
  suggestedRenewalDate?: string;
}

interface ProviderOption {
  id: string;
  label: string;
  active: boolean;
  accounts: string[];
}

function driverToProviderId(driver: string): string {
  if (driver === "claudeAgent") return "claude";
  return driver;
}

function providerDisplayName(provider: string, providerLabel?: string): string {
  if (providerLabel?.trim()) return providerLabel.trim();
  const preset = PROVIDER_PRESETS.find((p) => p.id === provider);
  if (preset) return preset.label;
  const entry = Object.values(PROVIDER_PRESENTATION).find(
    (p) => p.driverKind === provider || p.label.toLowerCase() === provider.toLowerCase(),
  );
  if (entry) return entry.label;
  return provider.charAt(0).toUpperCase() + provider.slice(1);
}

function providerInitials(label: string): string {
  const words = label.trim().split(/\s+/);
  if (words.length >= 2) return `${words[0]?.[0] ?? ""}${words[1]?.[0] ?? ""}`.toUpperCase();
  return label.slice(0, 2).toUpperCase();
}

function providerAccent(provider: string): string {
  const entry = Object.values(PROVIDER_PRESENTATION).find(
    (p) => p.driverKind === provider || driverToProviderId(p.driverKind) === provider,
  );
  return entry?.color ?? "var(--foreground)";
}

interface PlanDraft {
  id: string;
  isNew: boolean;
  provider: string;
  providerLabel: string;
  accountLabel: string;
  planName: string;
  startDate: string;
  nextRenewalDate: string;
  nextTouched: boolean;
  cycle: BillingCycle;
  cycleDays: string;
  paymentCard: string;
  price: string;
  currency: string;
  remindDaysBefore: number;
  status: BillingStatus;
  billingUrl: string;
  notes: string;
}

function createDraftFromPlan(plan?: BillingPlan, seed?: Partial<DetectedAccount>): PlanDraft {
  if (plan) {
    return {
      id: plan.id,
      isNew: false,
      provider: plan.provider,
      providerLabel: plan.providerLabel ?? providerDisplayName(plan.provider),
      accountLabel: plan.accountLabel ?? "",
      planName: plan.planName,
      startDate: plan.startDate,
      nextRenewalDate: plan.nextRenewalDate,
      nextTouched: true,
      cycle: plan.cycle,
      cycleDays: String(plan.cycleDays ?? 30),
      paymentCard: plan.paymentCard ?? "",
      price: plan.price !== undefined ? String(plan.price) : "",
      currency: plan.currency ?? "USD",
      remindDaysBefore: plan.remindDaysBefore,
      status: plan.status,
      billingUrl: plan.billingUrl ?? DEFAULT_BILLING_URLS[plan.provider] ?? "",
      notes: plan.notes ?? "",
    };
  }
  const provider = seed?.provider ?? "codex";
  const preset = PROVIDER_PRESETS.find((p) => p.id === provider);
  const startDate = todayIsoDate();
  const nextRenewalDate =
    seed?.suggestedRenewalDate ?? computeNextRenewalDate(startDate, "monthly");
  const accountLabel = seed?.accountLabel ?? "";
  return {
    id: "",
    isNew: true,
    provider,
    providerLabel: seed?.providerLabel ?? preset?.label ?? providerDisplayName(provider),
    accountLabel,
    planName: seed?.planName || preset?.defaultPlan || "Pro",
    startDate,
    nextRenewalDate,
    nextTouched: Boolean(seed?.suggestedRenewalDate),
    cycle: "monthly",
    cycleDays: "30",
    paymentCard: "",
    price: "",
    currency: "USD",
    remindDaysBefore: 5,
    status: "active",
    billingUrl: DEFAULT_BILLING_URLS[provider] ?? "",
    notes: "",
  };
}

export function UsageBillingSection({
  selectedEnvironmentIds,
  hiddenProviders,
  now,
}: {
  readonly selectedEnvironmentIds: ReadonlySet<EnvironmentId> | null;
  readonly hiddenProviders: ReadonlySet<UsageProviderKind>;
  readonly now: number;
}) {
  const plans = useBillingPlansStore((s) => s.plans);
  const upsertPlan = useBillingPlansStore((s) => s.upsertPlan);
  const removePlan = useBillingPlansStore((s) => s.removePlan);
  const setPlans = useBillingPlansStore((s) => s.setPlans);
  const toggleStatus = useBillingPlansStore((s) => s.toggleStatus);
  const syncLabel = useBillingSyncStatus((s) => s.label);

  const presentations = useAtomValue(environmentPresentations.presentationsWithProvidersAtom);
  const [filter, setFilter] = useState<FilterKind>("all");
  const [draft, setDraft] = useState<PlanDraft | null>(null);
  const [modalError, setModalError] = useState<string>("");
  const [notice, setNotice] = useState<string>("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(""), 3200);
    return () => clearTimeout(t);
  }, [notice]);

  const hiddenProviderIds = useMemo(() => {
    const set = new Set<string>();
    for (const p of hiddenProviders) {
      const driver = PROVIDER_PRESENTATION[p].driverKind;
      set.add(driver);
      set.add(driverToProviderId(driver));
    }
    return set;
  }, [hiddenProviders]);

  const detectedAccounts = useMemo<DetectedAccount[]>(() => {
    const filtered = new Map(
      [...presentations].filter(
        ([id]) => selectedEnvironmentIds === null || selectedEnvironmentIds.has(id),
      ),
    );
    const accounts = collectLimitAccounts(filtered);
    const seen = new Set<string>();
    const out: DetectedAccount[] = [];
    for (const account of accounts) {
      const provider = driverToProviderId(account.driver);
      if (hiddenProviderIds.has(provider)) continue;
      const acctLabel = (account.displayName ?? account.email ?? "").trim();
      const key = `${provider}:${acctLabel.toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);

      // Cursor exposes monthly reset timestamp (billingCycleEnd)
      const monthlyWin = account.limits.windows.find(
        (w) => w.resetsAt && /month/i.test(w.label ?? ""),
      );
      let suggestedRenewalDate: string | undefined;
      if (monthlyWin?.resetsAt) {
        const dt = new Date(monthlyWin.resetsAt);
        if (!Number.isNaN(dt.getTime())) {
          suggestedRenewalDate = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
        }
      }

      out.push({
        key,
        provider,
        providerLabel: providerDisplayName(provider),
        accountLabel: acctLabel,
        planName: account.plan?.trim() || PROVIDER_PRESETS.find((p) => p.id === provider)?.defaultPlan || "Pro",
        ...(suggestedRenewalDate ? { suggestedRenewalDate } : {}),
      });
    }
    return out;
  }, [presentations, selectedEnvironmentIds, hiddenProviderIds]);

  const providerOptions = useMemo<ProviderOption[]>(() => {
    const map = new Map<string, { label: string; active: boolean; accounts: Set<string> }>();
    for (const [envId, presentation] of presentations) {
      if (selectedEnvironmentIds !== null && !selectedEnvironmentIds.has(envId)) continue;
      for (const sp of presentation.serverConfig?.providers ?? []) {
        const id = driverToProviderId(sp.driver);
        const label = providerDisplayName(id);
        const isActive = Boolean(sp.enabled && sp.status === "ready");
        const existing = map.get(id) ?? { label, active: false, accounts: new Set<string>() };
        if (isActive) existing.active = true;
        const candidateAcct = (sp.displayName ?? "").trim();
        if (
          candidateAcct &&
          candidateAcct.toLowerCase() !== label.toLowerCase() &&
          candidateAcct.toLowerCase() !== id.toLowerCase()
        ) {
          existing.accounts.add(candidateAcct);
        }
        map.set(id, existing);
      }
    }
    for (const acct of detectedAccounts) {
      const existing = map.get(acct.provider);
      if (existing && acct.accountLabel) {
        existing.accounts.add(acct.accountLabel);
      }
    }
    if (map.size === 0) {
      return PROVIDER_PRESETS.filter((p) => p.id !== "custom").map((p) => ({
        id: p.id,
        label: p.label,
        active: true,
        accounts: [],
      }));
    }
    return [...map.entries()]
      .map(([id, info]) => ({
        id,
        label: info.label,
        active: info.active,
        accounts: [...info.accounts].sort((a, b) => a.localeCompare(b)),
      }))
      .sort((a, b) => {
        if (a.active !== b.active) return a.active ? -1 : 1;
        return a.label.localeCompare(b.label);
      });
  }, [presentations, selectedEnvironmentIds, detectedAccounts]);

  const providerFilteredPlans = useMemo(
    () => plans.filter((p) => !hiddenProviderIds.has(p.provider)),
    [plans, hiddenProviderIds],
  );

  const visiblePlans = useMemo(() => {
    return providerFilteredPlans
      .filter((p) => {
        if (filter === "soon") return isPlanRenewingSoon(p, now);
        if (filter === "active") return p.status === "active";
        if (filter === "canceled") return p.status === "canceled";
        return true;
      })
      .sort((a, b) => {
        if (a.status !== b.status) return a.status === "active" ? -1 : 1;
        return effectiveRenewalDate(a, now).localeCompare(effectiveRenewalDate(b, now));
      });
  }, [providerFilteredPlans, filter, now]);

  const unconfiguredAccounts = useMemo(() => {
    if (filter === "soon" || filter === "canceled") return [];
    return detectedAccounts.filter((acct) => {
      return !plans.some((p) => {
        if (p.provider !== acct.provider) return false;
        if (!acct.accountLabel) return true;
        return (p.accountLabel ?? "").trim().toLowerCase() === acct.accountLabel.toLowerCase();
      });
    });
  }, [detectedAccounts, plans, filter]);

  const groupedPlans = useMemo(() => {
    const map = new Map<string, BillingPlan[]>();
    for (const plan of visiblePlans) {
      const list = map.get(plan.provider) ?? [];
      list.push(plan);
      map.set(plan.provider, list);
    }
    return [...map.entries()];
  }, [visiblePlans]);

  const renewingSoonCount = countRenewingSoon(providerFilteredPlans, now);
  const activeCount = providerFilteredPlans.filter((p) => p.status === "active").length;
  const canceledCount = providerFilteredPlans.filter((p) => p.status === "canceled").length;

  const monthlyUsdTotal = useMemo(() => {
    let total = 0;
    let hasPrice = false;
    for (const p of providerFilteredPlans) {
      if (p.status !== "active" || p.price === undefined) continue;
      if ((p.currency ?? "USD") !== "USD") continue;
      hasPrice = true;
      if (p.cycle === "yearly") total += p.price / 12;
      else if (p.cycle === "custom" && p.cycleDays) total += (p.price / p.cycleDays) * 30;
      else total += p.price;
    }
    return hasPrice ? Math.round(total * 100) / 100 : null;
  }, [providerFilteredPlans]);

  const handleExport = () => {
    const json = exportBillingPlansJson(plans);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "t3code-billing-plans.json";
    a.click();
    URL.revokeObjectURL(url);
    setNotice("Exported billing plans JSON");
  };

  const handleImportFile = async (file: File) => {
    try {
      const text = await file.text();
      const imported = parseBillingPlansJson(text);
      const merged = normalizeBillingPlans([...plans, ...imported]);
      setPlans(merged);
      setNotice(`Imported & merged ${imported.length} plan(s)`);
    } catch {
      setNotice("Invalid JSON file");
    }
  };

  const handleSaveDraft = () => {
    if (!draft) return;
    if (!draft.planName.trim()) {
      setModalError("Plan name is required.");
      return;
    }
    const rawUrl = draft.billingUrl.trim();
    if (rawUrl && !isValidHttpUrl(rawUrl)) {
      setModalError("Subscription URL must be a valid http:// or https:// URL.");
      return;
    }
    const parsedPrice = draft.price.trim() ? Number(draft.price.trim()) : undefined;
    if (parsedPrice !== undefined && (!Number.isFinite(parsedPrice) || parsedPrice < 0)) {
      setModalError("Price must be a valid non-negative number.");
      return;
    }
    const existingIds = new Set(plans.map((p) => p.id));
    const finalId = draft.isNew
      ? uniquePlanId(
          `${draft.provider}-${draft.accountLabel.trim() || draft.planName.trim()}`,
          existingIds,
        )
      : draft.id;
    const saved = upsertPlan({
      id: finalId,
      provider: draft.provider,
      providerLabel: draft.providerLabel.trim() || providerDisplayName(draft.provider),
      planName: draft.planName.trim(),
      startDate: draft.startDate,
      nextRenewalDate: draft.nextRenewalDate,
      cycle: draft.cycle,
      remindDaysBefore: draft.remindDaysBefore,
      status: draft.status,
      ...(draft.accountLabel.trim() ? { accountLabel: draft.accountLabel.trim() } : {}),
      ...(draft.cycle === "custom" ? { cycleDays: Math.max(1, Number(draft.cycleDays) || 30) } : {}),
      ...(draft.paymentCard.trim() ? { paymentCard: draft.paymentCard.trim() } : {}),
      ...(parsedPrice !== undefined
        ? { price: parsedPrice, currency: draft.currency.trim() || "USD" }
        : {}),
      ...(rawUrl ? { billingUrl: rawUrl } : {}),
      ...(draft.notes.trim() ? { notes: draft.notes.trim() } : {}),
    });
    if (saved) {
      setModalError("");
      setDraft(null);
      setNotice(`Saved ${saved.providerLabel ?? saved.provider} · ${saved.planName}`);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Top summary bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border bg-card/50 px-5 py-4">
        <div className="flex flex-wrap items-center gap-7">
          <div>
            <div className="text-xs text-muted-foreground">Active plans</div>
            <div className="text-base font-semibold tabular-nums">
              {activeCount}
              {monthlyUsdTotal !== null ? (
                <span className="ms-1.5 text-sm font-normal text-muted-foreground">
                  · ${monthlyUsdTotal}/mo
                </span>
              ) : null}
            </div>
          </div>
          <div>
            <div className="text-xs text-muted-foreground">Renewing soon</div>
            <div
              className={cn(
                "text-base font-semibold tabular-nums",
                renewingSoonCount > 0 ? "text-warning" : "text-foreground",
              )}
            >
              {renewingSoonCount}
            </div>
          </div>
          <div>
            <div className="text-xs text-muted-foreground">Canceled</div>
            <div className="text-base font-semibold text-muted-foreground tabular-nums">
              {canceledCount}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {syncLabel ? (
            <span className="rounded-md border px-2.5 py-1 text-xs text-muted-foreground">
              {syncLabel}
            </span>
          ) : null}
          {notice ? (
            <span className="rounded-md bg-secondary px-2.5 py-1 text-xs text-foreground">
              {notice}
            </span>
          ) : null}
          <Button size="sm" variant="outline" onClick={handleExport} title="Export JSON">
            <DownloadIcon className="size-4" />
            Export
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => fileInputRef.current?.click()}
            title="Import JSON"
          >
            <UploadIcon className="size-4" />
            Import
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleImportFile(f);
              e.currentTarget.value = "";
            }}
          />
          <Button
            size="sm"
            onClick={() => {
              const firstActive = providerOptions.find((p) => p.active) ?? providerOptions[0];
              setDraft(
                createDraftFromPlan(
                  undefined,
                  firstActive
                    ? { provider: firstActive.id, providerLabel: firstActive.label }
                    : undefined,
                ),
              );
            }}
          >
            <PlusIcon className="size-4" />
            Add plan
          </Button>
        </div>
      </div>

      {/* Filter pills */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ["all", `All (${providerFilteredPlans.length})`],
              ["soon", `Renewing soon (${renewingSoonCount})`],
              ["active", `Auto-renew (${activeCount})`],
              ["canceled", `Canceled (${canceledCount})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={cn(
                "cursor-pointer rounded-md border px-3 py-1.5 text-sm font-medium transition-colors",
                filter === key
                  ? "border-border bg-secondary text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {label}
            </button>
          ))}
        </div>
        <span className="text-xs text-muted-foreground">
          Sorted by nearest renewal · ~/.t3/billing-plans/plans.json
        </span>
      </div>

      {/* Configured plans grouped by provider */}
      {groupedPlans.length === 0 && unconfiguredAccounts.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed py-12 text-center">
          <p className="text-sm text-muted-foreground">
            Chưa có gói đăng ký nào. Thêm thủ công hoặc nhờ agent thêm qua skill{" "}
            <code className="rounded bg-secondary px-1.5 py-0.5 text-xs">billing-plans</code>.
          </p>
          <Button size="sm" onClick={() => setDraft(createDraftFromPlan())}>
            <PlusIcon className="size-3.5" />
            Add plan
          </Button>
        </div>
      ) : null}

      {groupedPlans.map(([provider, groupPlans]) => {
        const displayName = providerDisplayName(provider, groupPlans[0]?.providerLabel);
        const accent = providerAccent(provider);
        return (
          <section key={provider} className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2 px-0.5">
              <h2 className="flex items-center gap-2.5 text-base font-semibold text-foreground">
                <span className="inline-flex size-6 items-center justify-center rounded-md border bg-secondary text-xs font-semibold">
                  {providerInitials(displayName)}
                </span>
                {displayName}
              </h2>
            </div>

            {groupPlans.map((plan) => {
              const effDate = effectiveRenewalDate(plan, now);
              const daysLeft = daysUntilIso(effDate, now);
              const progress = cycleProgressPercent(plan, now);
              const urgent = plan.status === "active" && daysLeft <= 2;
              const soon = plan.status === "active" && daysLeft <= plan.remindDaysBefore;

              const barFillStyle =
                plan.status === "canceled"
                  ? { backgroundColor: "var(--muted-foreground)", opacity: 0.35 }
                  : urgent
                    ? { backgroundColor: "var(--destructive)", opacity: 0.5 }
                    : soon
                      ? { backgroundColor: "var(--warning, #f59e0b)", opacity: 0.45 }
                      : { backgroundColor: accent, opacity: 0.45 };

              const countdownText =
                daysLeft < 0
                  ? `${Math.abs(daysLeft)}d`
                  : daysLeft === 0
                    ? "Today"
                    : `${daysLeft}d`;
              const countdownUnit =
                plan.status === "canceled"
                  ? daysLeft < 0
                    ? "ended"
                    : "until end"
                  : daysLeft < 0
                    ? "overdue"
                    : daysLeft === 0
                      ? "renews"
                      : "left";

              return (
                <div
                  key={plan.id}
                  className={cn(
                    "flex flex-col gap-3.5 rounded-xl border bg-card/40 p-5",
                    plan.status === "canceled" && "opacity-75",
                  )}
                >
                  <div className="grid grid-cols-1 items-center gap-4 md:grid-cols-[210px_1fr]">
                    <div className="flex flex-col gap-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
                        <span className="font-medium text-foreground">{plan.planName}</span>
                        {plan.accountLabel ? <span>· {plan.accountLabel}</span> : null}
                      </div>
                      <div className="flex items-baseline gap-1.5 tabular-nums">
                        <span
                          className={cn(
                            "text-3xl leading-tight font-semibold tracking-tight",
                            urgent
                              ? "text-destructive"
                              : soon
                                ? "text-warning"
                                : plan.status === "canceled"
                                  ? "text-muted-foreground"
                                  : "text-foreground",
                          )}
                        >
                          {countdownText}
                        </span>
                        <span className="text-sm text-muted-foreground">{countdownUnit}</span>
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {plan.status === "canceled" ? "Ends" : "Renews"} {formatFullDate(effDate)}
                      </div>
                    </div>

                    {/* Hatched progress bar matching UsageLimits */}
                    <div
                      className="relative flex h-9 items-center overflow-hidden rounded-lg border"
                      style={{
                        backgroundImage:
                          "repeating-linear-gradient(-45deg, rgba(128,128,128,0.12) 0px, rgba(128,128,128,0.12) 2px, transparent 2px, transparent 7px)",
                      }}
                    >
                      <div
                        className="h-full rounded-l-md transition-all"
                        style={{ width: `${Math.max(4, progress)}%`, ...barFillStyle }}
                      />
                      <span className="pointer-events-none absolute start-3 text-xs font-medium text-foreground">
                        {plan.status === "canceled"
                          ? "Canceled · Final cycle"
                          : `Cycle ${progress}%`}
                      </span>
                      <span className="pointer-events-none absolute end-2 rounded border bg-card/90 px-2.5 py-0.5 text-xs font-medium text-foreground tabular-nums">
                        ↻ {formatShortDate(effDate)}
                      </span>
                    </div>
                  </div>

                  {/* Metadata & Actions row */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-3">
                    <div className="flex flex-wrap items-center gap-2.5 text-sm text-muted-foreground">
                      {plan.paymentCard ? (
                        <span className="inline-flex items-center gap-1.5 rounded-md border bg-secondary/70 px-2.5 py-1 text-xs font-medium text-foreground">
                          <CreditCardIcon className="size-3.5 text-muted-foreground" />
                          {plan.paymentCard}
                        </span>
                      ) : null}
                      {plan.price !== undefined ? (
                        <span className="text-xs font-medium text-foreground/90 tabular-nums">
                          {plan.currency === "VND"
                            ? `${plan.price.toLocaleString()}₫`
                            : `${plan.currency === "USD" ? "$" : `${plan.currency} `}${plan.price}`}
                          /{plan.cycle === "yearly" ? "yr" : plan.cycle === "custom" ? `${plan.cycleDays ?? 30}d` : "mo"}
                        </span>
                      ) : null}
                      <span className="text-xs">Started {formatFullDate(plan.startDate)}</span>
                      {plan.notes ? (
                        <span className="max-w-sm truncate text-xs text-foreground/80">· {plan.notes}</span>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {plan.billingUrl && isValidHttpUrl(plan.billingUrl) ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            if (plan.billingUrl && isValidHttpUrl(plan.billingUrl)) {
                              window.open(plan.billingUrl, "_blank", "noopener,noreferrer");
                            }
                          }}
                        >
                          Manage sub
                          <ExternalLinkIcon className="size-3.5" />
                        </Button>
                      ) : null}
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => toggleStatus(plan.id)}
                        title={
                          plan.status === "active"
                            ? "Mark as canceled so it stops alerting"
                            : "Resume auto-renew tracking"
                        }
                      >
                        <RotateCcwIcon className="size-3.5" />
                        {plan.status === "active" ? "Mark canceled" : "Resume"}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setDraft(createDraftFromPlan(plan))}
                      >
                        <PencilIcon className="size-3.5" />
                        Edit
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })}
          </section>
        );
      })}

      {/* Detected accounts from T3 Code not yet configured */}
      {unconfiguredAccounts.length > 0 ? (
        <section className="flex flex-col gap-3">
          <h3 className="px-0.5 text-sm font-medium text-muted-foreground">
            Detected in T3 Code (chưa đặt ngày gia hạn)
          </h3>
          <div className="flex flex-col gap-2.5">
            {unconfiguredAccounts.map((acct) => (
              <div
                key={acct.key}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed px-4 py-3.5"
              >
                <div className="flex flex-wrap items-center gap-2.5 text-sm">
                  <span className="inline-flex size-6 items-center justify-center rounded-md border bg-secondary text-xs font-semibold">
                    {providerInitials(acct.providerLabel)}
                  </span>
                  <span className="font-medium text-foreground">{acct.providerLabel}</span>
                  {acct.accountLabel ? (
                    <span className="text-muted-foreground">· {acct.accountLabel}</span>
                  ) : null}
                  <span className="rounded bg-secondary px-2 py-0.5 text-xs text-muted-foreground">
                    {acct.planName}
                  </span>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setDraft(createDraftFromPlan(undefined, acct))}
                >
                  <PlusIcon className="size-3.5" />
                  Set renewal date
                </Button>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* Add / Edit Plan Modal */}
      {draft ? (
        <PlanEditModal
          draft={draft}
          error={modalError}
          providerOptions={providerOptions}
          onChange={(next) => {
            setModalError("");
            setDraft(next);
          }}
          onClose={() => {
            setModalError("");
            setDraft(null);
          }}
          onSave={handleSaveDraft}
          onDelete={
            draft.isNew
              ? undefined
              : () => {
                  removePlan(draft.id);
                  setModalError("");
                  setDraft(null);
                  setNotice("Deleted plan");
                }
          }
        />
      ) : null}
    </div>
  );
}

function PlanEditModal({
  draft,
  error,
  providerOptions,
  onChange,
  onClose,
  onSave,
  onDelete,
}: {
  readonly draft: PlanDraft;
  readonly error: string;
  readonly providerOptions: readonly ProviderOption[];
  readonly onChange: (next: PlanDraft) => void;
  readonly onClose: () => void;
  readonly onSave: () => void;
  readonly onDelete?: (() => void) | undefined;
}) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const activeProviders = providerOptions.filter((p) => p.active);
  const inactiveProviders = providerOptions.filter((p) => !p.active);
  const selectedProviderOption = providerOptions.find((p) => p.id === draft.provider);
  const hasProviderInList = draft.provider === "custom" || Boolean(selectedProviderOption);

  useEffect(() => {
    dialogRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  const update = (patch: Partial<PlanDraft>) => {
    const next = { ...draft, ...patch };
    if (!next.nextTouched && (patch.startDate || patch.cycle || patch.cycleDays)) {
      next.nextRenewalDate = computeNextRenewalDate(
        next.startDate,
        next.cycle,
        next.cycle === "custom" ? Number(next.cycleDays) || 30 : undefined,
      );
    }
    onChange(next);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={draft.isNew ? "Add billing plan" : "Edit billing plan"}
        className="flex max-h-[90vh] w-full max-w-2xl flex-col gap-5 overflow-y-auto rounded-2xl border bg-card p-6 shadow-2xl outline-none"
      >
        <div className="flex items-center justify-between border-b pb-3.5">
          <div>
            <h3 className="text-base font-semibold text-foreground">
              {draft.isNew ? "Add subscription plan" : `Edit · ${draft.providerLabel}`}
            </h3>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Lưu đồng bộ với ~/.t3/billing-plans/plans.json
            </p>
          </div>
          <Button size="icon-sm" variant="ghost" onClick={onClose} aria-label="Close">
            <XIcon className="size-4" />
          </Button>
        </div>

        {error ? (
          <div className="rounded-lg border border-destructive/40 bg-destructive-surface px-3 py-2 text-xs text-destructive">
            {error}
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground">
            Provider
            <select
              value={draft.provider}
              onChange={(e) => {
                const nextProvider = e.target.value;
                const opt = providerOptions.find((p) => p.id === nextProvider);
                const preset = PROVIDER_PRESETS.find((p) => p.id === nextProvider);
                const prevDefaultUrl = DEFAULT_BILLING_URLS[draft.provider] ?? "";
                const shouldReplaceUrl =
                  !draft.billingUrl.trim() || draft.billingUrl.trim() === prevDefaultUrl;
                update({
                  provider: nextProvider,
                  providerLabel:
                    nextProvider === "custom"
                      ? ""
                      : (opt?.label ?? preset?.label ?? providerDisplayName(nextProvider)),
                  ...(shouldReplaceUrl
                    ? { billingUrl: DEFAULT_BILLING_URLS[nextProvider] ?? "" }
                    : {}),
                  ...(draft.isNew && (preset || opt)
                    ? { planName: preset?.defaultPlan ?? `${opt?.label ?? nextProvider} Pro` }
                    : {}),
                });
              }}
              className="h-9 rounded-lg border bg-background px-3 text-sm text-foreground"
            >
              {!hasProviderInList ? (
                <option value={draft.provider}>
                  {draft.providerLabel || draft.provider}
                </option>
              ) : null}
              {activeProviders.length > 0 ? (
                <optgroup label="Active in T3 Code">
                  {activeProviders.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </optgroup>
              ) : null}
              {inactiveProviders.length > 0 ? (
                <optgroup label="Inactive in T3 Code">
                  {inactiveProviders.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label} (inactive)
                    </option>
                  ))}
                </optgroup>
              ) : null}
              <optgroup label="Other">
                <option value="custom">Custom</option>
              </optgroup>
            </select>
          </label>

          {draft.provider === "custom" ? (
            <label className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground">
              Provider name
              <input
                type="text"
                value={draft.providerLabel}
                onChange={(e) => update({ providerLabel: e.target.value })}
                placeholder="GitHub Copilot / Perplexity..."
                className="h-9 rounded-lg border bg-background px-3 text-sm text-foreground"
              />
            </label>
          ) : null}

          <label className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground">
            Plan name
            <input
              type="text"
              value={draft.planName}
              onChange={(e) => update({ planName: e.target.value })}
              placeholder="ChatGPT Plus / Google AI Pro"
              className="h-9 rounded-lg border bg-background px-3 text-sm text-foreground"
            />
          </label>

          <label className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground">
            Account / Email
            <input
              type="text"
              list={
                selectedProviderOption && selectedProviderOption.accounts.length > 0
                  ? "billing-account-suggestions"
                  : undefined
              }
              value={draft.accountLabel}
              onChange={(e) => update({ accountLabel: e.target.value })}
              placeholder="sonct_chat / email@..."
              className="h-9 rounded-lg border bg-background px-3 text-sm text-foreground"
            />
            {selectedProviderOption && selectedProviderOption.accounts.length > 0 ? (
              <datalist id="billing-account-suggestions">
                {selectedProviderOption.accounts.map((acct) => (
                  <option key={acct} value={acct} />
                ))}
              </datalist>
            ) : null}
          </label>

          <label className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground">
            Payment card / Method
            <input
              type="text"
              value={draft.paymentCard}
              onChange={(e) => update({ paymentCard: e.target.value })}
              placeholder="Visa **4242 / Apple Pay"
              className="h-9 rounded-lg border bg-background px-3 text-sm text-foreground"
            />
          </label>

          <label className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground">
            Signup date
            <input
              type="date"
              value={draft.startDate}
              onChange={(e) => update({ startDate: e.target.value })}
              className="h-9 rounded-lg border bg-background px-3 text-sm text-foreground"
            />
          </label>

          <label className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground">
            Next renewal / Expiry date
            <input
              type="date"
              value={draft.nextRenewalDate}
              onChange={(e) => update({ nextRenewalDate: e.target.value, nextTouched: true })}
              className="h-9 rounded-lg border bg-background px-3 text-sm text-foreground"
            />
          </label>

          <div className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground">
            Billing cycle
            <div className="flex gap-1.5">
              {(["monthly", "yearly", "custom"] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => update({ cycle: c })}
                  className={cn(
                    "h-9 flex-1 cursor-pointer rounded-lg border text-sm capitalize",
                    draft.cycle === c
                      ? "border-foreground bg-secondary font-medium text-foreground"
                      : "bg-background text-muted-foreground",
                  )}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground">
            Price (optional)
            <div className="flex gap-1.5">
              <input
                type="number"
                min={0}
                step="0.01"
                value={draft.price}
                onChange={(e) => update({ price: e.target.value })}
                placeholder="20"
                className="h-9 min-w-0 flex-1 rounded-lg border bg-background px-3 text-sm text-foreground"
              />
              <select
                value={draft.currency}
                onChange={(e) => update({ currency: e.target.value })}
                className="h-9 w-24 rounded-lg border bg-background px-2.5 text-sm text-foreground"
              >
                {!["USD", "VND", "EUR"].includes(draft.currency) && draft.currency ? (
                  <option value={draft.currency}>{draft.currency}</option>
                ) : null}
                <option value="USD">USD</option>
                <option value="VND">VND</option>
                <option value="EUR">EUR</option>
              </select>
            </div>
          </div>

          {draft.cycle === "custom" ? (
            <label className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground">
              Cycle days
              <input
                type="number"
                min={1}
                max={3650}
                value={draft.cycleDays}
                onChange={(e) => update({ cycleDays: e.target.value })}
                className="h-9 rounded-lg border bg-background px-3 text-sm text-foreground"
              />
            </label>
          ) : null}

          <div className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground">
            Remind before
            <div className="flex gap-1.5">
              {[3, 5, 7].map((days) => (
                <button
                  key={days}
                  type="button"
                  onClick={() => update({ remindDaysBefore: days })}
                  className={cn(
                    "h-9 flex-1 cursor-pointer rounded-lg border text-sm",
                    draft.remindDaysBefore === days
                      ? "border-foreground bg-secondary font-medium text-foreground"
                      : "bg-background text-muted-foreground",
                  )}
                >
                  {days}d
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground">
            Status
            <div className="flex gap-1.5">
              {(
                [
                  ["active", "Auto-renew"],
                  ["canceled", "Canceled"],
                ] as const
              ).map(([st, label]) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => update({ status: st })}
                  className={cn(
                    "h-9 flex-1 cursor-pointer rounded-lg border text-sm",
                    draft.status === st
                      ? "border-foreground bg-secondary font-medium text-foreground"
                      : "bg-background text-muted-foreground",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <label className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground sm:col-span-2">
            Subscription / Billing URL
            <input
              type="url"
              value={draft.billingUrl}
              onChange={(e) => update({ billingUrl: e.target.value })}
              placeholder="https://chatgpt.com/#settings/Subscription"
              className="h-9 rounded-lg border bg-background px-3 font-mono text-sm text-foreground"
            />
          </label>

          <label className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground sm:col-span-2">
            Notes
            <input
              type="text"
              value={draft.notes}
              onChange={(e) => update({ notes: e.target.value })}
              placeholder="Hủy trước 24/12 nếu ít dùng..."
              className="h-9 rounded-lg border bg-background px-3 text-sm text-foreground"
            />
          </label>
        </div>

        <div className="flex items-center justify-between border-t pt-4">
          {onDelete ? (
            <Button size="sm" variant="ghost" className="text-destructive" onClick={onDelete}>
              <Trash2Icon className="size-4" />
              Delete
            </Button>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button size="sm" onClick={onSave}>
              Save plan
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
