import type { ComponentProps, ReactElement, ReactNode } from "react";

import { Tooltip, TooltipPopup, TooltipTrigger } from "../components/ui/tooltip";

export function SummitTooltip({
  content,
  side = "top",
  children,
}: {
  content: ReactNode;
  side?: ComponentProps<typeof TooltipPopup>["side"];
  children: ReactElement;
}) {
  if (!content) return children;
  return (
    <Tooltip>
      <TooltipTrigger render={children} />
      <TooltipPopup side={side}>{content}</TooltipPopup>
    </Tooltip>
  );
}
