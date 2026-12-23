import { useQuotaSelection } from "./quotaSelection";
import { activeFirst, summaryWindows } from "./quotaSummary";
import { useAtomValue } from "@effect/atom-react";
import { settlePromise } from "@t3tools/client-runtime/state/runtime";
import { refreshUsageLimits } from "@t3tools/client-runtime/state/usage";
import {
  collectHttpQuotaSources,
  collectLimitAccounts,
  collectLimitPools,
  displayLimitWindows,
  paceOf,
  paceRemainingPercent,
  remainingPercent,
  usageLimitDisplayPercent,
} from "@t3tools/shared/usageLimits";
import { formatResetsIn } from "@t3tools/shared/usageLimitsCopy";
import type { EnvironmentId } from "@t3tools/contracts";
import {
  AlertTriangleIcon,
  GaugeIcon,
  LockKeyholeIcon,
  PinIcon,
  PinOffIcon,
  RefreshCwIcon,
  TrendingUpIcon,
  XIcon,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { barColor } from "../components/usage/UsageLimits";
import { PROVIDER_PRESENTATION } from "../components/usage/usageProviders";
import { useNowMinute } from "../hooks/useNowMinute";
import { useClientSettings } from "../hooks/useSettings";
import { useMessages } from "gt-react";
import { cn } from "../lib/utils";
import { SummitTooltip } from "./SummitTooltip";
import { useConnectedEnvironmentIds } from "../state/environments";
import { environmentPresentations } from "../state/presentation";
import { serverEnvironment } from "../state/server";
import { useAtomCommand } from "../state/use-atom-command";

export type QuotaSeverity = "locked" | "low" | "overPace" | "ok";

export interface QuotaWindowItem {
  readonly kind: string;
  readonly id: string;
  readonly label: string;
  readonly remaining: number;
  readonly timeLeft: number | null;
  readonly resetLabel: string | null;
  readonly severity: QuotaSeverity;
  readonly stale: boolean;
}

export interface QuotaAccountItem {
  readonly active: boolean;
  readonly id: string;
  readonly label: string;
  readonly machineLabel: string | null;
  readonly windows: readonly QuotaWindowItem[];
  readonly severity: QuotaSeverity;
  readonly tightestRemaining: number;
}

export interface QuotaProviderSummary {
  readonly active: boolean;
  readonly id: string;
  readonly label: string;
  readonly shortLabel: string;
  readonly color: string;
  readonly accounts: readonly QuotaAccountItem[];
  readonly severity: QuotaSeverity;
  readonly tightestRemaining: number;
  readonly tightestResetLabel: string | null;
  readonly oldestCheckedAtMs: number | null;
}

export const QUOTA_STALE_AFTER_MS = 5 * 60_000;

export function quotaSeverityRank(severity: QuotaSeverity): number {
  switch (severity) {
    case "locked":
      return 3;
    case "low":
      return 2;
    case "overPace":
      return 1;
    case "ok":
      return 0;
  }
}

export function maxQuotaSeverity(a: QuotaSeverity, b: QuotaSeverity): QuotaSeverity {
  return quotaSeverityRank(a) >= quotaSeverityRank(b) ? a : b;
}

/**
 * Bottleneck-first ordering: locked -> low -> overPace -> lowest remaining % -> label.
 */
export function sortQuotaProviders<
  T extends Pick<QuotaProviderSummary, "severity" | "tightestRemaining" | "label">,
>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => {
    const rankDiff = quotaSeverityRank(b.severity) - quotaSeverityRank(a.severity);
    if (rankDiff !== 0) return rankDiff;
    const remDiff = a.tightestRemaining - b.tightestRemaining;
    if (remDiff !== 0) return remDiff;
    return a.label.localeCompare(b.label);
  });
}

/**
 * Returns true when cached subscription quotas are old enough to trigger a quiet background refresh.
 */
export function shouldAutoRefreshQuotas(
  lastAutoRefreshMs: number,
  oldestCheckedAtMs: number | null,
  nowMs: number,
  staleAfterMs = QUOTA_STALE_AFTER_MS,
): boolean {
  if (nowMs - lastAutoRefreshMs < staleAfterMs) return false;
  if (oldestCheckedAtMs === null) return true;
  return nowMs - oldestCheckedAtMs >= staleAfterMs;
}

// Module-level refresh timestamp so switching surfaces (Bottom Bar <-> Canvas) never double-polls.
let lastGlobalQuotaRefreshMs = 0;

function shortProviderLabel(driver: string, fallback: string): string {
  switch (driver) {
    case "claudeAgent":
      return "Claude";
    case "codex":
      return "Codex";
    case "antigravity":
      return "Agy";
    case "opencode":
      return "OpenCode";
    case "cursor":
      return "Cursor";
    case "grok":
      return "Grok";
    case "pi":
      return "Pi";
    default:
      return fallback.split(/\s+/)[0] ?? fallback;
  }
}

function driverDisplayLabel(driver: string): string {
  for (const entry of Object.values(PROVIDER_PRESENTATION)) {
    if (entry.driverKind === driver) return entry.label;
  }
  return driver;
}

export function useSubscriptionQuotas(options?: {
  readonly autoRefreshWhenStale?: boolean;
}) {
  const autoRefreshWhenStale = options?.autoRefreshWhenStale ?? false;
  const selection = useQuotaSelection();
  const environmentId = selection?.environmentId;
  const instanceId = selection?.instanceId;
  const presentations = useAtomValue(environmentPresentations.presentationsWithProvidersAtom);
  const connectedEnvIds = useConnectedEnvironmentIds();
  const showUsed = useClientSettings((settings) => settings.usageLimitsShowUsed);
  const nowMinute = useNowMinute();
  const m = useMessages();
  const refreshProviders = useAtomCommand(serverEnvironment.refreshProviders, {
    reportFailure: false,
  });

  const [refreshing, setRefreshing] = useState(false);
  const [refreshedAt, setRefreshedAt] = useState(() => Date.now());

  const now = Math.max(refreshedAt, Date.parse(`${nowMinute}:00Z`) || Date.now());

  const providers: readonly QuotaProviderSummary[] = useMemo(() => {
    const config = environmentId ? presentations.get(environmentId)?.serverConfig : null;
    const selected = config?.providers.find((p) => p.instanceId === instanceId);
    const pools = collectLimitPools(collectLimitAccounts(presentations), now);
    const httpSources = collectHttpQuotaSources(presentations);
    const out: QuotaProviderSummary[] = [];

    for (const pool of pools) {
      const poolWindows = displayLimitWindows(pool);
      const color = barColor(pool.driver);
      const label = driverDisplayLabel(pool.driver);
      const shortLabel = shortProviderLabel(pool.driver, label);

      const accounts: QuotaAccountItem[] = [];
      let providerSeverity: QuotaSeverity = "ok";
      let providerTightest = 100;
      let providerReset: string | null = null;
      let oldestCheckedAtMs: number | null = null;

      pool.accounts.forEach((account, rowIdx) => {
        const checkedMs = Date.parse(account.limits.checkedAt);
        if (Number.isFinite(checkedMs)) {
          oldestCheckedAtMs =
            oldestCheckedAtMs === null ? checkedMs : Math.min(oldestCheckedAtMs, checkedMs);
        }
        const windows: QuotaWindowItem[] = [];
        let accSeverity: QuotaSeverity = "ok";
        let accTightest = 100;

        poolWindows.forEach((poolWin, colIdx) => {
          const col = poolWin.columns[rowIdx];
          if (!col || !col.window) return;
          const win = col.window;
          const winLabel = poolWin.label || win.label || win.id;
          const rem = remainingPercent(win);
          const timeLeft = paceRemainingPercent(win, now);
          const pace = paceOf(win, now);
          const resetsAtMs = win.resetsAt ? Date.parse(win.resetsAt) : Number.NaN;
          const stale = Number.isFinite(resetsAtMs) && resetsAtMs <= now;
          const isLocked = !stale && rem <= 0;
          const isLow = !stale && rem <= 20;
          const isOverPace = !stale && pace === "ahead";
          const severity: QuotaSeverity = stale
            ? "ok"
            : isLocked
              ? "locked"
              : isLow
                ? "low"
                : isOverPace
                  ? "overPace"
                  : "ok";
          const resetLabel = formatResetsIn(win, now, m) || null;

          windows.push({
            kind: win.kind,
            id: `${colIdx}:${win.id}`,
            label: winLabel,
            remaining: rem,
            timeLeft,
            resetLabel,
            severity,
            stale,
          });

          const isSecondaryModelQuota = /claude\s+and\s+gpt/i.test(winLabel);
          if (!stale && !isSecondaryModelQuota) {
            accSeverity = maxQuotaSeverity(accSeverity, severity);
            if (rem < accTightest) {
              accTightest = rem;
            }
            if (
              quotaSeverityRank(severity) > quotaSeverityRank(providerSeverity) ||
              (quotaSeverityRank(severity) === quotaSeverityRank(providerSeverity) &&
                rem < providerTightest)
            ) {
              providerSeverity = severity;
              providerTightest = rem;
              providerReset = resetLabel;
            }
          }
        });

        if (windows.length === 0) return;

        const envNames = account.environments.map((e) => e.label);
        const machineLabel =
          presentations.size > 1 && envNames.length > 0 ? envNames.join(", ") : null;

        accounts.push({
          active: !!selected && pool.driver === selected.driver && (
            account.key === `${environmentId}:${instanceId}` ||
            (account.namedBy?.environmentId === environmentId && account.namedBy?.instanceId === instanceId) ||
            (!!account.email && account.email === selected.auth.email &&
              pool.accounts.filter((a) => a.email === account.email).length === 1)
          ),
          id: `${pool.driver}:${rowIdx}:${account.key}`,
          label: account.displayName ?? account.email ?? label,
          machineLabel,
          windows,
          severity: accSeverity,
          tightestRemaining: accTightest,
        });
      });

      if (accounts.length === 0) continue;

      out.push({
        id: `pool:${pool.driver}`,
        label,
        shortLabel,
        color,
        accounts: activeFirst(accounts),
        active: accounts.some((a) => a.active),
        severity: providerSeverity,
        tightestRemaining: providerTightest,
        tightestResetLabel: providerReset,
        oldestCheckedAtMs,
      });
    }

    for (const source of httpSources) {
      const accounts: QuotaAccountItem[] = [];
      let providerSeverity: QuotaSeverity = "ok";
      let providerTightest = 100;
      let providerReset: string | null = null;

      for (const account of source.quotaAccounts ?? []) {
        const windows: QuotaWindowItem[] = account.windows.map((win) => {
          const remaining = remainingPercent(win);
          const severity: QuotaSeverity =
            remaining <= 0 ? "locked" : remaining <= 10 ? "low" : "ok";
          const resetLabel = formatResetsIn(win, now, m) || null;
          if (
            quotaSeverityRank(severity) > quotaSeverityRank(providerSeverity) ||
            (quotaSeverityRank(severity) === quotaSeverityRank(providerSeverity) &&
              remaining < providerTightest)
          ) {
            providerSeverity = severity;
            providerTightest = remaining;
            providerReset = resetLabel;
          }
          return {
            kind: win.kind,
            id: win.id,
            label: win.label,
            remaining,
            timeLeft: null,
            resetLabel,
            severity,
            stale: false,
          };
        });
        if (windows.length === 0) continue;
        const accTightest = windows.reduce((min, w) => Math.min(min, w.remaining), 100);
        const accSeverity = windows.reduce<QuotaSeverity>(
          (sev, w) => maxQuotaSeverity(sev, w.severity),
          "ok",
        );
        accounts.push({
          active: !!instanceId && !!config?.usageLimitSources?.some((local) =>
            local.kind === "http" && local.id === source.id &&
            local.quotaAccounts?.some((a) => a.id === account.id && a.providerInstanceId === instanceId)),
          id: `http:${source.key}:${account.id}`,
          label: account.label,
          machineLabel: null,
          windows,
          severity: accSeverity,
          tightestRemaining: accTightest,
        });
      }

      if (accounts.length === 0) continue;
      out.push({
        id: `http:${source.key}`,
        label: source.label,
        shortLabel: shortProviderLabel(source.key, source.label),
        color: "#38bdf8",
        accounts: activeFirst(accounts),
        active: accounts.some((a) => a.active),
        severity: providerSeverity,
        tightestRemaining: providerTightest,
        tightestResetLabel: providerReset,
        oldestCheckedAtMs: null,
      });
    }

    return sortQuotaProviders(out);
  }, [presentations, now, m, environmentId, instanceId]);

  const refreshFromServers = useCallback(async () => {
    if (refreshing || connectedEnvIds.length === 0) return;
    setRefreshing(true);
    lastGlobalQuotaRefreshMs = Date.now();
    try {
      await settlePromise(() =>
        Promise.all(
          connectedEnvIds.map((envId) =>
            refreshUsageLimits(
              envId as EnvironmentId,
              () =>
                refreshProviders({
                  environmentId: envId as EnvironmentId,
                  input: { limitsOnly: true, fresh: true },
                }),
              false,
            ),
          ),
        ),
      );
    } finally {
      setRefreshedAt(Date.now());
      setRefreshing(false);
    }
  }, [refreshing, connectedEnvIds, refreshProviders]);

  // Stale-aware background auto-refresh when opened/mounted
  useEffect(() => {
    if (!autoRefreshWhenStale || connectedEnvIds.length === 0) return;
    let oldest: number | null = null;
    for (const p of providers) {
      if (p.oldestCheckedAtMs !== null) {
        oldest = oldest === null ? p.oldestCheckedAtMs : Math.min(oldest, p.oldestCheckedAtMs);
      }
    }
    if (shouldAutoRefreshQuotas(lastGlobalQuotaRefreshMs, oldest, Date.now())) {
      void refreshFromServers();
    }
  }, [autoRefreshWhenStale, connectedEnvIds.length, providers, refreshFromServers]);

  const bottleneck = providers[0] ?? null;
  const ordered = useMemo(() => activeFirst(providers), [providers]);

  return {
    providers: ordered,
    hasSelection: !!selection,
    bottleneck,
    showUsed,
    refreshing,
    refreshNow: refreshFromServers,
    hasConnectedEnvs: connectedEnvIds.length > 0,
  };
}

// Match ThreadDetailsUsage tones using remaining quota even in "used" mode.
export function quotaColors(remaining: number, severity: QuotaSeverity) {
  if (remaining <= 10) {
    return { value: "text-error-foreground light:brightness-85", fill: "bg-error/15" };
  }
  if (remaining <= 20 || severity === "overPace") {
    return { value: "text-warning-foreground light:brightness-85", fill: "bg-warning/15" };
  }
  return { value: "text-foreground", fill: "bg-foreground/10" };
}

/**
 * Shared dense subscription quota ledger used in Bottom Bar popup, Canvas Usage popover,
 * and the Pinnable Canvas Quotas Tile.
 */
export function CompactSubscriptionQuotas({
  providers,
  showUsed,
  maxHeightClass = "max-h-72",
}: {
  readonly providers: readonly QuotaProviderSummary[];
  readonly showUsed: boolean;
  readonly maxHeightClass?: string;
}) {
  if (providers.length === 0) {
    return (
      <div className="py-5 text-center text-xs text-muted-foreground">
        No subscription quota windows reported yet.
      </div>
    );
  }

  return (
    <div className={cn("space-y-2.5 overflow-y-auto pr-0.5 [scrollbar-width:thin]", maxHeightClass)}>
      {providers.map((provider) => (
        <div
          key={provider.id}
          className="rounded-lg border border-border bg-background/55 px-2.5 py-2"
        >
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              <span
                className="size-2 shrink-0 rounded-full"
                style={{ backgroundColor: provider.color }}
              />
              <span className="truncate text-xs font-semibold text-foreground">
                {provider.label}
              </span>
            </div>
            {provider.severity === "locked" ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-foreground/5 px-1.5 py-0.5 text-3xs font-medium text-muted-foreground">
                <LockKeyholeIcon className="size-2.5" />
                Locked
              </span>
            ) : provider.severity === "low" ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-foreground/5 px-1.5 py-0.5 text-3xs font-medium text-muted-foreground">
                <AlertTriangleIcon className="size-2.5" />
                Low
              </span>
            ) : provider.severity === "overPace" ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-foreground/5 px-1.5 py-0.5 text-3xs font-medium text-muted-foreground">
                <TrendingUpIcon className="size-2.5" />
                Over pace
              </span>
            ) : null}
          </div>

          <div className="space-y-2">
            {provider.accounts.map((account) => (
              <div key={account.id} className="space-y-1">
                {provider.accounts.length > 1 || account.label !== provider.label || account.machineLabel || account.active ? (
                  <div className="flex items-center justify-between gap-2 text-3xs text-muted-foreground">
                    <span className="truncate font-medium text-foreground/80">{account.label}{account.active ? " · Current" : ""}</span>
                    {account.machineLabel ? (
                      <span className="shrink-0 truncate font-mono">
                        {account.machineLabel}
                      </span>
                    ) : null}
                  </div>
                ) : null}

                {account.windows.map((win) => {
                  const displayPct = usageLimitDisplayPercent(win.remaining, showUsed);
                  const fillPct = Math.max(0, Math.min(100, displayPct));
                  const paceTickPct =
                    win.timeLeft !== null
                      ? Math.max(0, Math.min(100, usageLimitDisplayPercent(win.timeLeft, showUsed)))
                      : null;
                  const colors = quotaColors(win.remaining, win.severity);

                  return (
                    <div key={win.id} className="space-y-0.5">
                      <div className="flex items-center justify-between gap-2 text-2xs">
                        <span className="truncate text-muted-foreground">{win.label}</span>
                        <span className="flex shrink-0 items-center gap-1.5 font-mono tabular-nums">
                          <span
                            className={cn(
                              "font-medium",
                              win.stale ? "text-muted-foreground" : colors.value,
                            )}
                          >
                            {Math.round(displayPct)}% {showUsed ? "used" : "left"}
                          </span>
                          {win.resetLabel ? (
                            <span className="text-3xs text-muted-foreground">
                              · {win.resetLabel}
                            </span>
                          ) : null}
                        </span>
                      </div>
                      <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-secondary/85">
                        <div
                          className={cn("h-full rounded-full transition-all", colors.fill)}
                          style={{
                            width: `${fillPct}%`,
                            opacity: win.stale ? 0.45 : 0.9,
                          }}
                        />
                        {paceTickPct !== null ? (
                          <div
                            className="absolute top-0 bottom-0 w-0.5 bg-foreground/75"
                            style={{ left: `calc(${paceTickPct}% - 1px)` }}
                            title="Expected pace marker"
                          />
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Option 1: Global Bottom Status Bar Subscription Quota Pills + Compact Pop-up.
 * Visible across Chat, Canvas, Home, Feed, and Spaces.
 */
export function BottomBarSubscriptionQuotas() {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLDivElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const { providers, showUsed, refreshing, refreshNow } = useSubscriptionQuotas({
    autoRefreshWhenStale: open,
  });

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
      }
    };
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (
        target &&
        !triggerRef.current?.contains(target) &&
        !popoverRef.current?.contains(target)
      ) {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("mousedown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("mousedown", onDown);
    };
  }, [open]);

  if (providers.length === 0) return null;

  const visiblePills = providers.slice(0, 3);
  const overflowCount = Math.max(0, providers.length - visiblePills.length);

  const rect = triggerRef.current?.getBoundingClientRect();
  const popLeft = rect
    ? Math.max(12, Math.min(window.innerWidth - 362, rect.left + rect.width / 2 - 175))
    : 12;
  const popBottom = rect ? Math.max(36, window.innerHeight - rect.top + 6) : 36;

  return (
    <>
      <div ref={triggerRef} className="inline-flex items-center gap-1">
        {visiblePills.map((p) => {
          const account = p.accounts[0];
          const windows = summaryWindows(account?.windows ?? []);
          return (
            <SummitTooltip
              key={p.id}
              content={
                <div className="max-h-[50vh] space-y-1 overflow-hidden">
                  <div className="font-medium">{p.label} · {showUsed ? "Used" : "Left"}</div>
                  {p.accounts.map((a) => (
                    <div key={a.id}>
                      <div className="font-medium">{a.label}{a.active ? " · Current" : a === account ? " · Shown" : ""}</div>
                      {a.windows.map((w) => (
                        <div key={w.id}>{w.label} · {w.stale ? "Expired" : `${usageLimitDisplayPercent(w.remaining, showUsed)}%`}{w.resetLabel && ` · ${w.resetLabel}`}</div>
                      ))}
                    </div>
                  ))}
                </div>
              }
            >
              <button
                type="button"
                onClick={() => setOpen((v) => !v)}
                className={cn(
                  "relative isolate inline-flex shrink-0 items-center gap-1.5 overflow-hidden rounded-md bg-foreground/[0.035] px-2 py-0.5 text-2xs text-foreground/80 transition-colors hover:bg-foreground/10 hover:text-foreground dark:bg-foreground/[0.055] dark:hover:bg-foreground/10",
                  open && "bg-foreground/10 dark:bg-foreground/10",
                )}
              >
                <span className="max-w-14 truncate">{p.shortLabel}</span>
                {windows.length === 0 ? "—" : windows.map((w, index) => (
                  <span key={w.id} className="inline-flex items-center gap-1 font-medium tabular-nums">
                    {index > 0 && <span className="text-muted-foreground/60">/</span>}
                    <span className={quotaColors(w.remaining, w.severity).value}>
                      <span className="sr-only">{w.label} </span>
                      {usageLimitDisplayPercent(w.remaining, showUsed)}%
                    </span>
                  </span>
                ))}
              </button>
            </SummitTooltip>
          );
        })}
        {overflowCount > 0 ? (
          <SummitTooltip content="Show all subscription limits">
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              className="rounded-full border border-border bg-background/50 px-1.5 py-0.5 text-3xs font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              +{overflowCount}
            </button>
          </SummitTooltip>
        ) : null}
      </div>

      {open && typeof document !== "undefined"
        ? createPortal(
            <div
              ref={popoverRef}
              className="fixed z-[9995] w-[350px] max-w-[92vw] rounded-xl border border-border bg-popover/98 p-3 shadow-2xl backdrop-blur"
              style={{ left: popLeft, bottom: popBottom }}
            >
              <div className="mb-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  <GaugeIcon className="size-3.5 text-primary" />
                  <span>Subscription Quotas</span>
                </div>
                <div className="flex items-center gap-1">
                  <SummitTooltip content="Refresh subscription quotas">
                    <button
                      type="button"
                      onClick={() => void refreshNow()}
                      disabled={refreshing}
                      className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-50"
                    >
                      <RefreshCwIcon className={cn("size-3", refreshing && "animate-spin")} />
                    </button>
                  </SummitTooltip>
                  <SummitTooltip content="Close">
                    <button
                      type="button"
                      onClick={() => setOpen(false)}
                      className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                    >
                      <XIcon className="size-3.5" />
                    </button>
                  </SummitTooltip>
                </div>
              </div>
              <CompactSubscriptionQuotas providers={providers} showUsed={showUsed} />
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

/**
 * Option 3b: Draggable & Resizable Pinnable Subscription Quotas Tile on Fleet Canvas.
 */
export function CanvasQuotasTileCard({
  x,
  y,
  w,
  h,
  onDragStart,
  onResizeStart,
  onUnpin,
}: {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly onDragStart: (e: React.PointerEvent) => void;
  readonly onResizeStart: (e: React.PointerEvent) => void;
  readonly onUnpin: () => void;
}) {
  const { providers, showUsed, refreshing, refreshNow } = useSubscriptionQuotas({
    autoRefreshWhenStale: true,
  });

  return (
    <div
      data-canvas-interactive
      className="absolute flex flex-col overflow-hidden rounded-2xl border border-border bg-popover/95 shadow-xl backdrop-blur"
      style={{ left: x, top: y, width: w, height: h }}
    >
      <div
        onPointerDown={onDragStart}
        className="flex shrink-0 cursor-grab items-center justify-between gap-2 border-b border-border bg-background/70 px-3 py-2 active:cursor-grabbing"
      >
        <div className="flex min-w-0 items-center gap-1.5 text-xs font-semibold text-foreground">
          <GaugeIcon className="size-3.5 shrink-0 text-primary" />
          <span className="truncate">Subscription Quotas</span>
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          <SummitTooltip content="Refresh subscription quotas">
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => void refreshNow()}
              disabled={refreshing}
              className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-50"
            >
              <RefreshCwIcon className={cn("size-3", refreshing && "animate-spin")} />
            </button>
          </SummitTooltip>
          <SummitTooltip content="Unpin from canvas">
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={onUnpin}
              className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              <PinOffIcon className="size-3" />
            </button>
          </SummitTooltip>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-2.5 [scrollbar-width:thin]">
        <CompactSubscriptionQuotas
          providers={providers}
          showUsed={showUsed}
          maxHeightClass="max-h-none"
        />
      </div>

      {/* Bottom-right resize grip */}
      <div
        onPointerDown={onResizeStart}
        className="absolute right-0 bottom-0 size-4 cursor-nwse-resize"
        title="Drag to resize quotas tile"
      >
        <svg viewBox="0 0 12 12" className="size-3 text-muted-foreground">
          <path
            d="M3 11L11 3M7 11L11 7"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
        </svg>
      </div>
    </div>
  );
}

export { PinIcon };
