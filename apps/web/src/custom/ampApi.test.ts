import { describe, expect, it } from "vite-plus/test";
import {
  ampApiUrl,
  ampThreadWebUrl,
  buildAmpThreadTree,
  buildAmpToT3AcpLinkMap,
  compareAmpThreads,
  dedupeAmpThreads,
  exportAmpThreadAsMarkdown,
  extractAmpThreadId,
  extractSubThreadIds,
  formatAmpRepoLabel,
  getAmpCapabilities,
  hasAmpScope,
  mergeAmpRawMessages,
  normalizeAmpBaseUrl,
  normalizeAmpMessages,
  type AmpRawMessage,
  type AmpThread,
} from "./ampApi";

describe("ampApi URL & thread ID helpers", () => {
  it("normalizes custom workspace domains and strips trailing /api/v2", () => {
    expect(normalizeAmpBaseUrl("")).toBe("https://ampcode.com");
    expect(normalizeAmpBaseUrl("https://ampcode.com/api/v2/")).toBe("https://ampcode.com");
    expect(normalizeAmpBaseUrl("acme.ampcode.app/")).toBe("https://acme.ampcode.app");
    expect(ampApiUrl("https://acme.ampcode.app/api/v2", "/user/threads")).toBe(
      "https://acme.ampcode.app/api/v2/user/threads",
    );
    expect(ampThreadWebUrl("https://acme.ampcode.app", "T-019abc")).toBe(
      "https://acme.ampcode.app/threads/T-019abc",
    );
  });

  it("extracts Amp thread IDs from bare IDs or full URLs", () => {
    expect(extractAmpThreadId("T-019b8c7d-1234-7000-8000-abcdef123456")).toBe(
      "T-019b8c7d-1234-7000-8000-abcdef123456",
    );
    expect(
      extractAmpThreadId("https://ampcode.com/threads/T-019b8c7d-1234-7000-8000-abcdef123456?foo=1"),
    ).toBe("T-019b8c7d-1234-7000-8000-abcdef123456");
    expect(extractAmpThreadId("not-a-thread")).toBeNull();
  });

  it("formats repository labels cleanly", () => {
    expect(
      formatAmpRepoLabel({ url: "https://github.com/thelaggingway/t3code.git", dir: "apps/web" }),
    ).toBe("thelaggingway/t3code/apps/web");
    expect(formatAmpRepoLabel({ url: "https://github.com/org/repo" })).toBe("org/repo");
  });
});

describe("ampApi scopes & capabilities", () => {
  it("recognizes both v2 scopes and deprecated aliases", () => {
    expect(hasAmpScope(["amp.api:threads:read"], "amp.api:threads.meta:read")).toBe(true);
    expect(hasAmpScope(["amp.api:threads:read"], "amp.api:threads.contents:read")).toBe(true);
    expect(hasAmpScope(["amp.api:threads:create"], "amp.api:threads:write")).toBe(true);
    expect(hasAmpScope(["amp.api:threads.meta:read"], "amp.api:threads:write")).toBe(false);
  });

  it("derives capabilities by actor type", () => {
    const userCaps = getAmpCapabilities({
      type: "user",
      id: "user_1",
      scopes: ["amp.api:threads.meta:read", "amp.api:threads.contents:read", "amp.api:threads:write"],
    });
    expect(userCaps.canReadMeta).toBe(true);
    expect(userCaps.canReadContents).toBe(true);
    expect(userCaps.canWriteThreads).toBe(true);
    expect(userCaps.isM2M).toBe(false);

    const m2mCaps = getAmpCapabilities({
      type: "m2m",
      id: "client_1",
      scopes: ["amp.api:threads.meta:read", "amp.api:threads.contents:read", "amp.api:threads:write"],
    });
    expect(m2mCaps.canWriteThreads).toBe(false);
    expect(m2mCaps.isM2M).toBe(true);
  });
});

describe("dedupeAmpThreads & buildAmpThreadTree", () => {
  it("deduplicates overlapping pagination results keeping fresher entry", () => {
    const older: AmpThread = {
      id: "T-1",
      title: "Old title",
      updatedAt: "2026-12-17T01:00:00Z",
    };
    const newer: AmpThread = {
      id: "T-1",
      title: "New title",
      updatedAt: "2026-12-17T02:00:00Z",
    };
    const other: AmpThread = {
      id: "T-2",
      title: "Other",
      updatedAt: "2026-12-17T03:00:00Z",
    };

    const result = dedupeAmpThreads([older, other, newer]);
    expect(result.map((t) => t.id)).toEqual(["T-2", "T-1"]);
    expect(result[1]?.title).toBe("New title");
  });

  it("nests embedded subThreads objects & parentThreadID without cycling, and sorts most recent first", () => {
    const threads: AmpThread[] = [
      {
        id: "T-older-root",
        title: "Older Root",
        updatedAt: "2026-12-17T01:00:00Z",
        subThreads: [
          {
            id: "T-embedded-child",
            title: "Embedded Child (freshest!)",
            updatedAt: "2026-12-17T06:00:00Z",
          },
        ],
      },
      { id: "T-root", title: "Root", updatedAt: "2026-12-17T05:00:00Z" },
      { id: "T-child", title: "Child", parentThreadID: "T-root", updatedAt: "2026-12-17T04:00:00Z" },
      { id: "T-orphan", title: "Orphan Sub", parentThreadID: "T-unloaded-parent", updatedAt: "2026-12-17T05:30:00Z" },
      { id: "T-cycle-a", title: "A", parentThreadID: "T-cycle-b", updatedAt: "2026-12-17T03:00:00Z" },
      { id: "T-cycle-b", title: "B", parentThreadID: "T-cycle-a", updatedAt: "2026-12-17T02:00:00Z" },
    ];

    expect(extractSubThreadIds(threads[0]!)).toEqual(["T-embedded-child"]);

    const { roots, orphanSubThreadCount } = buildAmpThreadTree(threads, {
      sortBy: "recent",
      hideOrphanSubThreads: true,
    });
    expect(orphanSubThreadCount).toBe(1);
    // T-older-root bubbles to #1 because its embedded child is at 06:00
    expect(roots[0]?.thread.id).toBe("T-older-root");
    expect(roots[0]?.children.map((c) => c.thread.id)).toEqual(["T-embedded-child"]);
    expect(roots.find((n) => n.thread.id === "T-root")?.children.map((c) => c.thread.id)).toEqual([
      "T-child",
    ]);
    // Orphan sub-thread hidden when hideOrphanSubThreads: true
    expect(roots.some((n) => n.thread.id === "T-orphan")).toBe(false);
    // Cycle nodes must not disappear
    const allIds: string[] = [];
    const walk = (nodes: typeof roots) => {
      for (const n of nodes) {
        allIds.push(n.thread.id);
        walk(n.children);
      }
    };
    walk(roots);
    expect(allIds.sort()).toEqual([
      "T-child",
      "T-cycle-a",
      "T-cycle-b",
      "T-embedded-child",
      "T-older-root",
      "T-root",
    ]);
  });

  it("sorts threads accurately across sort modes and matches T3 ACP sessions", () => {
    const a: AmpThread = {
      id: "T-1",
      title: "Zebra task",
      createdAt: "2026-12-17T01:00:00Z",
      updatedAt: "2026-12-17T05:00:00Z",
      stats: { messageCount: 4, userMessageCount: 2, lastUserMessageAt: "2026-12-17T04:00:00Z" },
      repositories: [{ url: "https://github.com/thelaggingway/t3code" }],
    };
    const b: AmpThread = {
      id: "T-2",
      title: "Alpha task",
      createdAt: "2026-12-17T02:00:00Z",
      updatedAt: "2026-12-17T03:00:00Z",
      stats: { messageCount: 25, userMessageCount: 10 },
    };
    expect(compareAmpThreads(a, b, "recent")).toBeLessThan(0);
    expect(compareAmpThreads(a, b, "messages")).toBeGreaterThan(0);
    expect(compareAmpThreads(a, b, "title")).toBeGreaterThan(0);

    const links = buildAmpToT3AcpLinkMap(
      [a, b],
      [
        {
          key: "local:th-1",
          id: "th-1",
          environmentId: "local",
          title: "Unrelated title",
          projectName: "t3code",
          providerInstanceId: "amp-acp",
          activeProviderThreadId: "T-2",
          groupId: "g-1",
          groupName: "Core",
          groupColor: "#f97316",
          updatedAtMs: Date.parse("2026-12-17T03:00:00Z"),
        },
        {
          key: "local:th-2",
          id: "th-2",
          environmentId: "local",
          title: "Zebra task",
          projectName: "t3code",
          providerInstanceId: "amp",
          activeProviderThreadId: null,
          groupId: "g-2",
          groupName: "Frontend",
          groupColor: "#38bdf8",
          updatedAtMs: Date.parse("2026-12-17T05:00:00Z"),
        },
      ],
    );
    expect(links.get("T-2")?.matchKind).toBe("session_id");
    expect(links.get("T-2")?.groupName).toBe("Core");
    expect(links.get("T-1")?.matchKind).toBe("title_repo");
    expect(links.get("T-1")?.groupName).toBe("Frontend");
  });
});

describe("normalizeAmpMessages & exportAmpThreadAsMarkdown", () => {
  it("pairs tool_result blocks onto initiating tool_use cards and folds pure tool-result turns", () => {
    const raw: AmpRawMessage[] = [
      {
        messageID: "M-1",
        role: "user",
        authorUserID: "user_123",
        createdAt: "2026-12-17T05:00:00Z",
        content: [{ type: "text", text: "Check git status" }],
      },
      {
        messageID: "M-2",
        role: "assistant",
        createdAt: "2026-12-17T05:00:02Z",
        content: [
          { type: "thinking", thinking: "Let me run git status." },
          { type: "tool_use", id: "tu-1", name: "Bash", input: { cmd: "git status -sb" } },
        ],
      },
      {
        messageID: "M-3",
        role: "user",
        createdAt: "2026-12-17T05:00:03Z",
        content: [
          {
            type: "tool_result",
            toolUseID: "tu-1",
            run: { status: "done", result: { output: "## main...origin/main" } },
          },
        ],
      },
      {
        messageID: "M-4",
        role: "assistant",
        createdAt: "2026-12-17T05:00:05Z",
        content: [{ type: "text", text: "Working tree is clean on `main`." }],
      },
    ];

    const msgs = normalizeAmpMessages(raw);
    expect(msgs).toHaveLength(3);
    expect(msgs[0]?.isHumanUser).toBe(true);
    expect(msgs[1]?.blocks[0]?.kind).toBe("thinking");
    const toolBlock = msgs[1]?.blocks[1];
    expect(toolBlock?.kind).toBe("tool_use");
    if (toolBlock?.kind === "tool_use") {
      expect(toolBlock.summary).toBe("git status -sb");
      expect(toolBlock.pairedResult?.output).toBe("## main...origin/main");
      expect(toolBlock.pairedResult?.isError).toBe(false);
    }

    const md = exportAmpThreadAsMarkdown(
      { id: "T-demo", title: "Git check", agentState: { state: "idle", updatedAt: "2026-12-17T05:00:05Z" } },
      msgs,
    );
    expect(md).toContain("# Git check");
    expect(md).toContain("`Bash` — git status -sb");
    expect(md).toContain("Working tree is clean on `main`.");
  });

  it("handles unknown block types defensively without throwing", () => {
    const msgs = normalizeAmpMessages([
      {
        messageID: "M-9",
        role: "assistant",
        content: [{ type: "future_widget", payload: { score: 42 } }],
      },
    ]);
    expect(msgs).toHaveLength(1);
    expect(msgs[0]?.blocks[0]?.kind).toBe("unknown");
  });

  it("merges tail message pages deduplicating by messageID and updating newer versions", () => {
    const existing: AmpRawMessage[] = [
      { messageID: "M-1", messageVersion: 1, role: "user", content: "Hi" },
      { messageID: "M-2", messageVersion: 1, role: "assistant", content: "Thinking..." },
    ];
    const incoming: AmpRawMessage[] = [
      { messageID: "M-2", messageVersion: 2, role: "assistant", content: "Done!" },
      { messageID: "M-3", messageVersion: 1, role: "user", content: "Thanks" },
    ];
    const merged = mergeAmpRawMessages(existing, incoming);
    expect(merged.map((m) => m.messageID)).toEqual(["M-1", "M-2", "M-3"]);
    expect(merged[1]?.content).toBe("Done!");
  });
});
