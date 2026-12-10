import { useMemo } from "react";

import { useConnectedEnvironmentIds, useEnvironments } from "../state/environments";
import { useProjects, useThreadShells } from "../state/entities";
import { createInitialDemoEnvironments } from "./demoData";
import type { CustomEnvironmentItem, CustomThreadItem, CustomThreadStatus } from "./types";
import { useCustomWorkspaceStore } from "./workspaceStore";

function deriveRealStatus(shell: ReturnType<typeof useThreadShells>[number]): CustomThreadStatus {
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

  const realEnvironments = useEnvironments();
  const connectedEnvIds = useConnectedEnvironmentIds();
  const realProjects = useProjects();
  const realShells = useThreadShells();

  const showDemo = demoMode;

  const environments: CustomEnvironmentItem[] = useMemo(() => {
    const real: CustomEnvironmentItem[] = realEnvironments.environments.map((env) => ({
      id: String(env.environmentId),
      label: env.label || String(env.environmentId),
      device: env.displayUrl || env.label || String(env.environmentId),
      connected: connectedEnvIds.includes(env.environmentId),
    }));
    return showDemo ? [...real, ...createInitialDemoEnvironments()] : real;
  }, [realEnvironments, connectedEnvIds, showDemo]);

  const envMap = useMemo(() => new Map(environments.map((e) => [e.id, e])), [environments]);

  const projectMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const p of realProjects) {
      m.set(`${p.environmentId}:${p.id}`, p.title);
      m.set(String(p.id), p.title);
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
          : s.forkedFrom && "threadId" in s.forkedFrom
            ? `${envId}:${s.forkedFrom.threadId}`
            : null;
        const basePinned = Boolean(s.pinnedAt);
        const pinned = key in pinnedOverrides ? Boolean(pinnedOverrides[key]) : basePinned;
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
          status: deriveRealStatus(s),
          hasPendingApproval: s.hasPendingApprovals || s.hasPendingUserInput,
          pinned,
          updatedAtMs: Date.parse(s.updatedAt) || Date.parse(s.createdAt) || Date.now(),
          nativeParentKey,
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
  }, [realShells, showDemo, demoThreads, envMap, projectMap, pinnedOverrides]);

  const groupOfThread = useMemo(() => {
    const m = new Map<string, string>();
    for (const g of groups) {
      for (const k of g.memberThreadKeys) m.set(k, g.id);
    }
    return m;
  }, [groups]);

  const childCountByParent = useMemo(() => {
    const m = new Map<string, number>();
    const valid = new Set(allThreads.map((t) => t.key));
    for (const t of allThreads) {
      const parent = parentByThreadKey[t.key] ?? t.nativeParentKey;
      if (parent && parent !== t.key && valid.has(parent)) {
        m.set(parent, (m.get(parent) ?? 0) + 1);
      }
    }
    return m;
  }, [allThreads, parentByThreadKey]);

  return {
    showDemo,
    environments,
    allThreads,
    groupOfThread,
    childCountByParent,
  };
}
