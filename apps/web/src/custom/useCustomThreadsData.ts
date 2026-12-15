import { useAtomValue } from "@effect/atom-react";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import { useMemo } from "react";

import {
  useConnectedEnvironmentIds,
  useEnvironments,
  usePrimaryEnvironmentId,
} from "../state/environments";
import { useProjects } from "../state/entities";
import { environmentThreadShells } from "../state/threads";
import { createInitialDemoEnvironments } from "./demoData";
import { resolveAutoGroupId, resolveThreadActivityMs } from "./filterUtils";
import type { CustomEnvironmentItem, CustomThreadItem, CustomThreadStatus } from "./types";
import { useCustomWorkspaceStore } from "./workspaceStore";

function deriveRealStatus(shell: EnvironmentThreadShell): CustomThreadStatus {
  if (shell.archivedAt) return "archived";
  const runState = shell.latestRun?.status;
  const isWorking =
    shell.remoteWorking === true ||
    runState === "running" ||
    runState === "starting" ||
    (shell.runningSubagentCount ?? 0) > 0;
  if (isWorking) return "working";
  if (
    shell.settledOverride === "settled" ||
    (shell.settledAt && shell.settledOverride !== "active")
  ) {
    return "settled";
  }
  return "idle";
}

export function useCustomThreadsData() {
  const demoMode = useCustomWorkspaceStore((s) => s.demoMode);
  const demoThreads = useCustomWorkspaceStore((s) => s.demoThreads);
  const pinnedOverrides = useCustomWorkspaceStore((s) => s.pinnedOverrides);
  const parentByThreadKey = useCustomWorkspaceStore((s) => s.parentByThreadKey);
  const groups = useCustomWorkspaceStore((s) => s.groups);
  const threadLabels = useCustomWorkspaceStore((s) => s.threadLabels);

  const realEnvironments = useEnvironments();
  const primaryEnvironmentId = usePrimaryEnvironmentId();
  const connectedEnvIds = useConnectedEnvironmentIds();
  const realProjects = useProjects();
  const realShells = useAtomValue(environmentThreadShells.threadShellsAtom);

  const showDemo = demoMode;

  const environments: CustomEnvironmentItem[] = useMemo(() => {
    const primaryId = primaryEnvironmentId ? String(primaryEnvironmentId) : null;
    const real: CustomEnvironmentItem[] = realEnvironments.environments.map((env) => {
      const id = String(env.environmentId);
      return {
        id,
        label: env.label || id,
        device: env.displayUrl || env.label || id,
        connected: connectedEnvIds.includes(env.environmentId),
        isPrimary: primaryId !== null && id === primaryId,
      };
    });
    // Pin primary/local machine first, then connected machines, then disconnected
    real.sort((a, b) => {
      if (a.isPrimary && !b.isPrimary) return -1;
      if (!a.isPrimary && b.isPrimary) return 1;
      if (a.connected && !b.connected) return -1;
      if (!a.connected && b.connected) return 1;
      return a.label.localeCompare(b.label);
    });
    return showDemo ? [...real, ...createInitialDemoEnvironments()] : real;
  }, [realEnvironments, primaryEnvironmentId, connectedEnvIds, showDemo]);

  const envMap = useMemo(() => new Map(environments.map((e) => [e.id, e])), [environments]);

  const projectMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const p of realProjects) {
      m.set(`${p.environmentId}:${p.id}`, p.title);
      m.set(String(p.id), p.title);
    }
    return m;
  }, [realProjects]);

  const projectCwdMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const p of realProjects) {
      if (p.workspaceRoot) {
        m.set(`${p.environmentId}:${p.id}`, p.workspaceRoot);
        m.set(String(p.id), p.workspaceRoot);
      }
    }
    return m;
  }, [realProjects]);

  const allThreads: CustomThreadItem[] = useMemo(() => {
    const real: CustomThreadItem[] = realShells
      .filter((s) => !s.deletedAt)
      .map((s) => {
        const envId = String(s.environmentId);
        const key = `${envId}:${s.id}`;
        const env = envMap.get(envId);
        const nativeParentKey = s.delegatedFrom
          ? `${s.delegatedFrom.environmentId}:${s.delegatedFrom.threadId}`
          : s.lineage?.parentThreadId
            ? `${envId}:${s.lineage.parentThreadId}`
            : s.forkedFrom && "threadId" in s.forkedFrom
              ? `${envId}:${s.forkedFrom.threadId}`
              : null;
        const basePinned = Boolean(s.pinnedAt);
        const pinned = key in pinnedOverrides ? Boolean(pinnedOverrides[key]) : basePinned;
        const cwd =
          s.worktreePath ??
          projectCwdMap.get(`${envId}:${s.projectId}`) ??
          projectCwdMap.get(String(s.projectId)) ??
          null;
        return {
          key,
          id: String(s.id),
          environmentId: envId,
          environmentLabel: env?.label ?? envId,
          deviceLabel: env?.device ?? envId,
          projectId: String(s.projectId),
          projectName:
            projectMap.get(`${envId}:${s.projectId}`) ??
            projectMap.get(String(s.projectId)) ??
            String(s.projectId),
          title: s.title || "Untitled thread",
          branch: s.branch,
          cwd,
          status: deriveRealStatus(s),
          hasPendingApproval: s.hasPendingApprovals || s.hasPendingUserInput,
          pinned,
          updatedAtMs: resolveThreadActivityMs(s),
          nativeParentKey,
          providerInstanceId: String(s.runtime?.providerInstanceId ?? s.modelSelection.instanceId),
          modelSlug: s.modelSelection.model,
          isDemo: false,
        };
      });

    const demo: CustomThreadItem[] = showDemo
      ? demoThreads.map((t) => ({
          ...t,
          pinned: t.key in pinnedOverrides ? Boolean(pinnedOverrides[t.key]) : t.pinned,
        }))
      : [];

    return [...real, ...demo].sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  }, [realShells, showDemo, demoThreads, envMap, projectMap, projectCwdMap, pinnedOverrides]);

  const effectiveParentByKey = useMemo(() => {
    const valid = new Set(allThreads.map((t) => t.key));
    const m = new Map<string, string>();
    for (const t of allThreads) {
      const parent = parentByThreadKey[t.key] ?? t.nativeParentKey;
      if (parent && parent !== t.key && valid.has(parent)) {
        m.set(t.key, parent);
      }
    }
    return m;
  }, [allThreads, parentByThreadKey]);

  // Direct + inherited + auto-matched group membership
  const groupOfThread = useMemo(() => {
    const direct = new Map<string, string>();
    for (const g of groups) {
      for (const k of g.memberThreadKeys) direct.set(k, g.id);
    }
    const resolved = new Map<string, string>(direct);
    for (const t of allThreads) {
      if (resolved.has(t.key)) continue;
      let cur = effectiveParentByKey.get(t.key);
      const seen = new Set<string>([t.key]);
      while (cur && !seen.has(cur)) {
        seen.add(cur);
        const gId = direct.get(cur);
        if (gId) {
          resolved.set(t.key, gId);
          break;
        }
        cur = effectiveParentByKey.get(cur);
      }
      if (!resolved.has(t.key)) {
        const autoId = resolveAutoGroupId(t, groups);
        if (autoId) resolved.set(t.key, autoId);
      }
    }
    return resolved;
  }, [groups, allThreads, effectiveParentByKey]);

  // Direct + inherited labels for nested child threads
  const effectiveLabelsOfThread = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const t of allThreads) {
      const own = threadLabels[t.key] ?? [];
      if (own.length > 0) {
        m.set(t.key, own);
        continue;
      }
      let cur = effectiveParentByKey.get(t.key);
      const seen = new Set<string>([t.key]);
      while (cur && !seen.has(cur)) {
        seen.add(cur);
        const parentLabels = threadLabels[cur];
        if (parentLabels && parentLabels.length > 0) {
          m.set(t.key, parentLabels);
          break;
        }
        cur = effectiveParentByKey.get(cur);
      }
    }
    return m;
  }, [allThreads, threadLabels, effectiveParentByKey]);

  const childCountByParent = useMemo(() => {
    const m = new Map<string, number>();
    for (const [, parent] of effectiveParentByKey) {
      m.set(parent, (m.get(parent) ?? 0) + 1);
    }
    return m;
  }, [effectiveParentByKey]);

  return {
    showDemo,
    environments,
    allThreads,
    groupOfThread,
    effectiveParentByKey,
    effectiveLabelsOfThread,
    childCountByParent,
  };
}
