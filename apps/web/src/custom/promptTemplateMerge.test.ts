import { expect, it } from "vite-plus/test";
import { mergePromptTemplates } from "./promptTemplateMerge";

const a = { id: "local", name: "review", description: "Check", tags: ["git"], body: "$1" };
const file = { ...a, id: "file", body: "disk" };
const edit = { ...a, body: "local" };

it("migrates existing templates, imports files and converges", () => {
  const other = { ...file, name: "another" };
  const first = mergePromptTemplates([], [a], [other]);
  expect(first.upsert).toEqual([a]);
  expect(first.result).toEqual([a, other]);
  const next = mergePromptTemplates(first.result, first.result, [other, { ...a, id: "new" }]);
  expect(next.upsert).toEqual([]);
  expect(next.remove).toEqual([]);
  expect(next.result).toEqual(first.result);
});
it("propagates edits, deletes and renames in both directions", () => {
  expect(mergePromptTemplates([a], [a], [file]).result).toEqual([{ ...file, id: a.id }]);
  expect(mergePromptTemplates([a], [edit], [a]).upsert).toEqual([edit]);
  expect(mergePromptTemplates([a], [a], []).result).toEqual([]);
  expect(mergePromptTemplates([a], [], [a]).remove).toEqual(["review"]);
  const renamed = { ...a, name: "new" };
  expect(mergePromptTemplates([a], [renamed], [a])).toMatchObject({ upsert: [renamed], remove: ["review"] });
});
it("preserves concurrent edits and does not erase newer disk content", () => {
  const merge = mergePromptTemplates([a], [edit], [file]);
  expect(merge.conflicts).toEqual(["review-local-1"]);
  expect(merge.result.map((t) => t.body)).toEqual(["local", "disk"]);
  expect(mergePromptTemplates([a], [], [file]).result).toEqual([file]);
  expect(mergePromptTemplates([a], [edit], []).upsert[0]?.name).toBe("review-local-1");
  expect(mergePromptTemplates([], [a], [file]).result).toHaveLength(2);
});
