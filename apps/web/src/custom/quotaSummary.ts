export function summaryWindows<T extends { kind: string; label: string; stale: boolean }>(
  windows: readonly T[],
): T[] {
  const live = windows.filter((w) => !w.stale);
  const general = live.filter((w) => !/claude\s+and\s+gpt/i.test(w.label));
  const candidates = general.length ? general : live;
  const pair = ["session", "weekly"].flatMap((kind) => {
    const matches = candidates.filter((w) => w.kind === kind);
    const match = matches.find((w) => w.label.trim().toLowerCase() === kind) ?? matches[0];
    return match ? [match] : [];
  });
  return pair.length ? pair : candidates.slice(0, 2);
}

export function activeFirst<T extends { active: boolean }>(items: readonly T[]): T[] {
  return [...items.filter((item) => item.active), ...items.filter((item) => !item.active)];
}
