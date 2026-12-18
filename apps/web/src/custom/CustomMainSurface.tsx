import type { ReactNode } from "react";
import { useLocation } from "@tanstack/react-router";

import { CustomAmpView } from "./CustomAmpView";
import { CustomCanvasView } from "./CustomCanvasView";
import { CustomCapyView } from "./CustomCapyView";
import { CustomCouncilView } from "./CustomCouncilView";
import { CustomFeedView } from "./CustomFeedView";
import { CustomHomeView } from "./CustomHomeView";
import { CustomHopliteView } from "./CustomHopliteView";
import { CustomSpaceView } from "./CustomSpaceView";
import { CustomSwarmView } from "./CustomSwarmView";
import { useCustomWorkspaceStore } from "./workspaceStore";

export function CustomMainSurface({ children }: { children: ReactNode }) {
  const location = useLocation();
  const sidebarMode = useCustomWorkspaceStore((s) => s.sidebarMode);
  const zenMode = useCustomWorkspaceStore((s) => s.zenMode);
  const activeSurface = useCustomWorkspaceStore((s) => s.activeSurface);

  if (
    sidebarMode === "stock" ||
    zenMode ||
    activeSurface.kind === "chat" ||
    location.pathname.startsWith("/settings")
  ) {
    return <>{children}</>;
  }

  if (activeSurface.kind === "home") {
    return <CustomHomeView />;
  }

  if (activeSurface.kind === "feed") {
    return <CustomFeedView />;
  }

  if (activeSurface.kind === "canvas") {
    return <CustomCanvasView>{children}</CustomCanvasView>;
  }

  if (activeSurface.kind === "council") {
    return <CustomCouncilView councilId={activeSurface.councilId} />;
  }

  if (activeSurface.kind === "swarm") {
    return <CustomSwarmView swarmId={activeSurface.swarmId} />;
  }

  if (activeSurface.kind === "amp") {
    return <CustomAmpView initialThreadId={activeSurface.threadId ?? null} />;
  }

  if (activeSurface.kind === "capy") {
    return <CustomCapyView initialThreadId={activeSurface.threadId ?? null} />;
  }

  if (activeSurface.kind === "hoplite") {
    return <CustomHopliteView initialThreadId={activeSurface.threadId ?? null} />;
  }

  return <CustomSpaceView groupId={activeSurface.groupId} />;
}
