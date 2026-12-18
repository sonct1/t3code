import { describe, expect, it } from "vite-plus/test";

import {
  buildCreateThreadPayload,
  buildHopliteToT3AcpLinkMap,
  buildHopliteAuthHeaders,
  createUuid,
  decodeTtydServerFrame,
  encodeTtydBinaryInput,
  encodeTtydHandshake,
  encodeTtydInput,
  encodeTtydResize,
  extractMessageText,
  extractNativeThreadIdFromProviderThreadId,
  formatMicrosUsd,
  normalizeHopliteReasoningInput,
  parseHopliteSseChunk,
} from "./hopliteApi";

describe("hopliteApi auth headers", () => {
  it("selects CLI proxy injection in cli mode", () => {
    expect(buildHopliteAuthHeaders({ authMode: "cli", apiKey: "hop_ignored" })).toEqual({
      "X-Hoplite-Auth-Mode": "cli",
    });
  });

  it("uses Bearer key in key mode", () => {
    expect(buildHopliteAuthHeaders({ authMode: "key", apiKey: "hop_personal_123" })).toEqual({
      Authorization: "Bearer hop_personal_123",
    });
  });

  it("switches between Personal key and CLI key in hybrid mode", () => {
    expect(buildHopliteAuthHeaders({ authMode: "hybrid", apiKey: "hop_personal_123" })).toEqual({
      Authorization: "Bearer hop_personal_123",
    });
    expect(
      buildHopliteAuthHeaders({
        authMode: "hybrid",
        apiKey: "hop_personal_123",
        preferCliKey: true,
      }),
    ).toEqual({
      "X-Hoplite-Auth-Mode": "cli",
    });
    expect(buildHopliteAuthHeaders({ authMode: "hybrid", apiKey: "" })).toEqual({
      "X-Hoplite-Auth-Mode": "cli",
    });
  });
});

describe("hopliteApi T3 ACP cross-linking", () => {
  it("extracts encoded nativeThreadId from T3 derived ProviderThreadId", () => {
    expect(
      extractNativeThreadIdFromProviderThreadId(
        "provider-thread:provider:acpRegistry:provider-instance:acpRegistry_hoplite:native-thread:2f7c9a10-abcd-4321",
      ),
    ).toBe("2f7c9a10-abcd-4321");

    expect(
      extractNativeThreadIdFromProviderThreadId(
        "provider-thread:provider:acpRegistry:provider-instance:acpRegistry_hoplite:native-thread:thr%3A123",
      ),
    ).toBe("thr:123");

    expect(extractNativeThreadIdFromProviderThreadId("bare-id-without-marker")).toBeNull();
  });

  it("maps only Hoplite ACP threads by authoritative native ID", () => {
    const map = buildHopliteToT3AcpLinkMap([
      {
        key: "env1:t3_1",
        id: "t3_1",
        environmentId: "env1",
        title: "Fix auth",
        projectName: "web",
        groupName: "Backend",
        providerInstanceId: "acpRegistry_hoplite",
        activeProviderThreadId:
          "provider-thread:provider:acpRegistry:provider-instance:acpRegistry_hoplite:native-thread:hop_thr_42",
      },
      {
        key: "env1:t3_2",
        id: "t3_2",
        environmentId: "env1",
        title: "Capy thread",
        projectName: "web",
        providerInstanceId: "acpRegistry_capy",
        activeProviderThreadId:
          "provider-thread:provider:acpRegistry:provider-instance:acpRegistry_capy:native-thread:capy_1",
      },
    ]);

    expect(map.size).toBe(1);
    expect(map.get("hop_thr_42")).toEqual({
      t3ThreadKey: "env1:t3_1",
      t3ThreadId: "t3_1",
      t3EnvironmentId: "env1",
      label: "T3 · Backend",
      title: "Fix auth",
    });
  });
});

describe("hopliteApi SSE parser", () => {
  it("parses id, event, and multi-line data fields", () => {
    const parsed = parseHopliteSseChunk(
      'id: cur_abc\nevent: run.completed\ndata: {"id":"ev_1","type":"run.completed"}',
    );
    expect(parsed).toEqual({
      sseId: "cur_abc",
      sseEvent: "run.completed",
      dataText: '{"id":"ev_1","type":"run.completed"}',
    });
  });

  it("ignores comment-only keepalive blocks", () => {
    expect(parseHopliteSseChunk(": keepalive")).toBeNull();
  });
});

describe("hopliteApi ttyd directional framing", () => {
  it("encodes handshake, UTF-8 input, binary input, and resize frames", () => {
    const hs = new TextDecoder().decode(encodeTtydHandshake(120, 40));
    expect(JSON.parse(hs)).toEqual({ AuthToken: "", columns: 120, rows: 40 });

    const inp = encodeTtydInput("ls\n");
    expect(inp[0]).toBe(0x30);
    expect(new TextDecoder().decode(inp.subarray(1))).toBe("ls\n");

    const bin = encodeTtydBinaryInput("\x03\xff");
    expect(Array.from(bin)).toEqual([0x30, 0x03, 0xff]);

    const rsz = encodeTtydResize(100, 30);
    expect(rsz[0]).toBe(0x31);
    expect(JSON.parse(new TextDecoder().decode(rsz.subarray(1)))).toEqual({
      columns: 100,
      rows: 30,
    });
  });

  it("decodes server output with streaming UTF-8 across frames, title, and preferences", () => {
    const dec = new TextDecoder("utf-8");
    // Euro sign € is E2 82 AC split across two ttyd output frames
    const f1 = decodeTtydServerFrame(new Uint8Array([0x30, 0xe2, 0x82]), dec);
    const f2 = decodeTtydServerFrame(new Uint8Array([0x30, 0xac]), dec);
    expect(f1.kind === "output" ? f1.text : "").toBe("");
    expect(f2.kind === "output" ? f2.text : "").toBe("€");

    const titleFrame = decodeTtydServerFrame(
      new Uint8Array([0x31, ...new TextEncoder().encode("bash — /workspace")]),
      dec,
    );
    expect(titleFrame).toEqual({ kind: "title", title: "bash — /workspace" });

    const prefFrame = decodeTtydServerFrame(
      new Uint8Array([0x32, ...new TextEncoder().encode('{"fontSize":13}')]),
      dec,
    );
    expect(prefFrame).toEqual({ kind: "preferences", raw: '{"fontSize":13}' });
  });
});

describe("hopliteApi formatting", () => {
  it("formats microdollars to USD", () => {
    expect(formatMicrosUsd(1_250_000)).toBe("$1.25");
    expect(formatMicrosUsd(2500)).toBe("$0.0025");
    expect(formatMicrosUsd(null)).toBe("—");
  });

  it("extracts text from string or block array content", () => {
    expect(extractMessageText({ id: "1", role: "user", content: "hello" })).toBe("hello");
    expect(
      extractMessageText({
        id: "2",
        role: "assistant",
        content: [{ type: "text", text: "line 1" }, { type: "text", text: "line 2" }],
      }),
    ).toBe("line 1\nline 2");
  });
});

describe("hopliteApi OpenAPI payload compliance", () => {
  it("serializes reasoning as { mode } object and omits empty optional fields", () => {
    expect(normalizeHopliteReasoningInput("medium")).toEqual({ mode: "medium" });
    expect(normalizeHopliteReasoningInput({ mode: "high" })).toEqual({ mode: "high" });
    expect(normalizeHopliteReasoningInput("")).toBeUndefined();

    expect(
      buildCreateThreadPayload(
        {
          projectId: "proj_123",
          prompt: "Fix tests",
          title: "  ",
          model: "",
          reasoning: "high",
          speed: "fast",
        },
        "op_1",
      ),
    ).toEqual({
      projectId: "proj_123",
      prompt: "Fix tests",
      clientOperationId: "op_1",
      reasoning: { mode: "high" },
      speed: "fast",
    });
  });

  it("generates valid UUIDs for Swarm clientMessageId", () => {
    expect(createUuid()).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
  });
});
