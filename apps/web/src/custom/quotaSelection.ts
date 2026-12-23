import { useLocation } from "@tanstack/react-router";
import type { EnvironmentId, ProviderInstanceId } from "@t3tools/contracts";
import { useEffect, useMemo } from "react";
import { create } from "zustand";
import { composerTargetKey } from "../composerDraftStore";
import { useThreadModelSelection } from "../state/entities";
import { parseComposerRouteTarget } from "./composerRoute";

interface Selection {
  environmentId: EnvironmentId;
  instanceId: ProviderInstanceId;
}

declare module "@tanstack/react-router" {
  interface HistoryState {
    quotaSelection?: Selection | null;
  }
}

const useSelections = create<Record<string, Selection | undefined>>(() => ({}));

// Key by target so a second mounted composer cannot overwrite the active thread.
export function useReportQuotaSelection(
  key: string,
  environmentId: EnvironmentId,
  instanceId: ProviderInstanceId,
) {
  useEffect(() => {
    const selection = { environmentId, instanceId };
    useSelections.setState({ [key]: selection });
    return () => {
      if (useSelections.getState()[key] !== selection) return;
      const next = { ...useSelections.getState() };
      delete next[key];
      useSelections.setState(next, true);
    };
  }, [key, environmentId, instanceId]);
}

export function useQuotaSelection() {
  const pathname = useLocation({ select: (location) => location.pathname });
  // Usage has no thread in its URL. Scope the originating account to this history
  // entry so other threads and direct visits to Usage don't inherit it.
  const usageSelection = useLocation({
    select: (location) => location.pathname === "/usage" ? location.state.quotaSelection : null,
  });
  const target = useMemo(() => parseComposerRouteTarget(pathname), [pathname]);
  const ref = typeof target === "string" ? null : target;
  const selection = useSelections((state) => target ? state[composerTargetKey(target)] : undefined);
  const saved = useThreadModelSelection(selection ? null : ref);
  return usageSelection ?? selection ?? (
    ref && saved ? { environmentId: ref.environmentId, instanceId: saved.instanceId } : null
  );
}
