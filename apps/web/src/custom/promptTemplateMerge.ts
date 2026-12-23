import type { PromptTemplate } from "./promptTemplates";

// The filename is the shared identity. Keep UI-only IDs stable while a form is open.
export function templateContent(t?: PromptTemplate) {
  return t && JSON.stringify([t.description, t.argumentHint ?? "", t.tags, t.color ?? "", t.body]);
}

export function mergePromptTemplates(
  baseline: readonly PromptTemplate[],
  local: readonly PromptTemplate[],
  disk: readonly PromptTemplate[],
) {
  const before = new Map(baseline.map((t) => [t.name, templateContent(t)]));
  const remote = new Map(disk.map((t) => [t.name, t]));
  const used = new Set([...local, ...disk, ...baseline].map((t) => t.name));
  const result: PromptTemplate[] = [];
  const upsert: PromptTemplate[] = [];
  const remove: string[] = [];
  const conflicts: string[] = [];

  for (const item of local) {
    const name = item.name;
    const original = before.get(name);
    const file = remote.get(name);
    const here = templateContent(item);
    const there = templateContent(file);
    const duplicate = result.some((t) => t.name === name);
    if (duplicate || (original !== here && original !== there && here !== there)) {
      // A competing edit or deletion must never wipe out unsynced local work.
      let suffix = 1;
      const stem = name.slice(0, 100);
      while (used.has(`${stem}-local-${suffix}`)) suffix++;
      const copy = { ...item, name: `${stem}-local-${suffix}`, id: crypto.randomUUID() };
      used.add(copy.name);
      conflicts.push(copy.name);
      upsert.push(copy);
      result.push(copy);
      if (duplicate) continue;
    } else if (here !== original && here !== there) {
      upsert.push(item);
      result.push(item);
      remote.delete(name);
      continue;
    }
    if (file) result.push(here === there ? item : { ...file, id: item.id });
    remote.delete(name);
  }
  for (const [name, file] of remote) {
    if (before.has(name) && before.get(name) === templateContent(file)) remove.push(name);
    else result.push(file);
  }
  return { result, upsert, remove, conflicts };
}
