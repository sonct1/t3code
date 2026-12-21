import { describe, expect, it } from "vite-plus/test";

import { routeSegments } from "./threadRoute";

describe("routeSegments", () => {
  it("decodes the ids of threads started by the CLI or another agent", () => {
    expect(routeSegments("/env-1/mcp%3A1f0c")).toEqual(["env-1", "mcp:1f0c"]);
    expect(routeSegments("/env-1/mcp:1f0c")).toEqual(["env-1", "mcp:1f0c"]);
  });

  it("keeps a segment that is not valid percent-encoding", () => {
    expect(routeSegments("/env-1/50%")).toEqual(["env-1", "50%"]);
  });

  it("ignores empty segments", () => {
    expect(routeSegments("/")).toEqual([]);
  });
});
