import { scopeProjectRef } from "@t3tools/client-runtime/environment";
import type { ScopedProjectRef } from "@t3tools/contracts";

import { openCommandPalette } from "../commandPaletteBus";
import { useHandleNewThread } from "../hooks/useHandleNewThread";
import { useProjects } from "../state/entities";
import { useCustomWorkspaceStore } from "./workspaceStore";

/**
 * Opens the stock composer from any surface: leaves the open view, picks a project (the current
 * thread's, the default, then the first live one) and puts the caret in the composer.
 */
export function useStartNewThread() {
  const { activeDraftThread, activeThread, defaultProjectRef, handleNewThread } =
    useHandleNewThread();
  const projects = useProjects();

  return (preferred?: ScopedProjectRef | null) => {
    const firstLiveProject = projects.find((project) => project.archivedAt == null) ?? null;
    const targetRef =
      preferred ??
      (activeThread ? scopeProjectRef(activeThread.environmentId, activeThread.projectId) : null) ??
      (activeDraftThread
        ? scopeProjectRef(activeDraftThread.environmentId, activeDraftThread.projectId)
        : null) ??
      defaultProjectRef ??
      (firstLiveProject
        ? scopeProjectRef(firstLiveProject.environmentId, firstLiveProject.id)
        : null);
    useCustomWorkspaceStore.getState().closeSurface();
    if (!targetRef) {
      openCommandPalette({ open: "add-project" });
      return;
    }
    void Promise.resolve(handleNewThread(targetRef)).then(() => {
      requestAnimationFrame(() => {
        document
          .querySelector<HTMLElement>(
            '[data-slot="composer-shell"] [contenteditable="true"], [data-slot="composer-shell"] textarea',
          )
          ?.focus();
      });
    });
  };
}
