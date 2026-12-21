import { useEffect, useState } from "react";

/**
 * A stock element, tracked while mounted. ChatView replaces its header and composer overlay when
 * the thread changes and offers no slot, so they are watched for rather than read once.
 */
export function useStockElement(selector: string | null): HTMLElement | null {
  const [element, setElement] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (!selector) {
      setElement(null);
      return;
    }
    const find = () => setElement(document.querySelector<HTMLElement>(selector));
    find();
    const observer = new MutationObserver(find);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [selector]);
  return element;
}
