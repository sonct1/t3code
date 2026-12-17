import { describe, expect, it } from "vite-plus/test";
import {
  buildCapyToT3AcpLinkMap,
  dedupeAndSortCapyThreads,
  exportCapyThreadAsMarkdown,
  extractCapyThreadId,
  mergeCapyMessages,
  type CapyMessage,
  type CapyT3AcpCandidate,
  type CapyThread,
} from "./capyApi";

describe("extractCapyThreadId", () => {
  it("extracts jam_ / thr_ thread IDs from raw strings and Capy URLs", () => {
    expect(extractCapyThreadId("jam_01jabc12345")).toBe("jam_01jabc12345");
    expect(extractCapyThreadId("thr_9876543210")).toBe("thr_9876543210");
    expect(extractCapyThreadId("https://capy.ai/threads/jam_01jabc12345?foo=bar")).toBe(
      "jam_01jabc12345",
    );
    expect(extractCapyThreadId("hello world")).toBeNull();
    expect(extractCapyThreadId("")).toBeNull();
  });
});

describe("dedupeAndSortCapyThreads", () => {
  it("deduplicates by id, keeps newest snapshot, and sorts most recent first", () => {
    const aOld: CapyThread = {
      id: "jam_a",
      title: "Older A",
      status: "idle",
      updatedAt: "2026-12-10T10:00:00Z",
    };
    const aNew: CapyThread = {
      id: "jam_a",
      title: "Updated A",
      status: "working",
      lastActivityAt: "2026-12-15T12:00:00Z",
    };
    const bMid: CapyThread = {
      id: "jam_b",
      title: "Mid B",
      status: "idle",
      updatedAt: "2026-12-12T10:00:00Z",
    };
    const sorted = dedupeAndSortCapyThreads([bMid, aOld, aNew]);
    expect(sorted.map((t) => t.id)).toEqual(["jam_a", "jam_b"]);
    expect(sorted[0]?.title).toBe("Updated A");
    expect(sorted[0]?.status).toBe("working");
  });
});

describe("mergeCapyMessages", () => {
  it("updates existing messages in place and appends new ones without duplicates", () => {
    const existing: CapyMessage[] = [
      { id: "m1", source: "user", text: "hi" },
      { id: "m2", source: "assistant", text: "part 1" },
    ];
    const incoming: CapyMessage[] = [
      { id: "m2", source: "assistant", text: "part 1 + part 2" },
      { id: "m3", source: "tool", tool: "bash", text: "ok" },
    ];
    const merged = mergeCapyMessages(existing, incoming);
    expect(merged.map((m) => m.id)).toEqual(["m1", "m2", "m3"]);
    expect(merged[1]?.text).toBe("part 1 + part 2");
  });
});

describe("buildCapyToT3AcpLinkMap", () => {
  it("matches Capy threads to T3 ACP threads by exact session ID or normalized title", () => {
    const capyThreads: CapyThread[] = [
      { id: "jam_exact_1234", title: "Alpha", status: "working" },
      { id: "jam_title_5678", title: "Deploy Fleet", status: "idle" },
    ];
    const t3Threads: CapyT3AcpCandidate[] = [
      {
        key: "env:t1",
        id: "t1",
        environmentId: "env",
        title: "Different title",
        projectName: "t3code",
        providerInstanceId: "acpRegistry_capy",
        activeProviderThreadId: "jam_exact_1234",
        groupId: "g1",
        groupName: "Core",
        updatedAtMs: 1000,
      },
      {
        key: "env:t2",
        id: "t2",
        environmentId: "env",
        title: "deploy fleet",
        projectName: "server-fleet",
        providerInstanceId: "acpRegistry_capy",
        activeProviderThreadId: null,
        groupId: null,
        groupName: null,
        updatedAtMs: 900,
      },
      {
        key: "env:t3",
        id: "t3",
        environmentId: "env",
        title: "Deploy Fleet",
        projectName: "other",
        providerInstanceId: "codex",
        activeProviderThreadId: "jam_exact_1234",
        updatedAtMs: 2000,
      },
    ];
    const map = buildCapyToT3AcpLinkMap(capyThreads, t3Threads);
    expect(map.get("jam_exact_1234")?.t3ThreadId).toBe("t1");
    expect(map.get("jam_exact_1234")?.groupName).toBe("Core");
    expect(map.get("jam_title_5678")?.t3ThreadId).toBe("t2");
    expect(map.size).toBe(2);
  });
});

describe("exportCapyThreadAsMarkdown", () => {
  it("renders title, metadata, and messages cleanly", () => {
    const md = exportCapyThreadAsMarkdown(
      { id: "jam_12345678", title: "Fix CI", status: "idle" },
      [
        { id: "1", source: "user", text: "Please fix CI" },
        { id: "2", source: "assistant", model: "claude-opus-4-6", text: "Done." },
      ],
    );
    expect(md).toContain("# Fix CI");
    expect(md).toContain("https://capy.ai/threads/jam_12345678");
    expect(md).toContain("## Capy (claude-opus-4-6)");
    expect(md).toContain("Done.");
  });
});
