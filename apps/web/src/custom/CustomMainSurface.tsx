import type { ReactNode } from "react";

import { CustomFeedView } from "./CustomFeedView";
import { CustomHomeView } from "./CustomHomeView";
import { CustomSpaceView } from "./CustomSpaceView";
import { useCustomWorkspaceStore } from "./workspaceStore";

export function CustomMainSurface({ children }: { children: ReactNode }) {
  const sidebarMode = useCustomWorkspaceStore((s) => s.sidebarMode);
  const zenMode = useCustomWorkspaceStore((s) => s.zenMode);
  const activeSurface = useCustomWorkspaceStore((s) => s.activeSurface);

  if (sidebarMode === "stock" || zenMode || activeSurface.kind === "chat") {
    return <>{children}</>;
  }

  if (activeSurface.kind === "home") {
    return <CustomHomeView />;
  }

  if (activeSurface.kind === "feed") {
    return <CustomFeedView />;
  }

  return <CustomSpaceView groupId={activeSurface.groupId} />;
}
