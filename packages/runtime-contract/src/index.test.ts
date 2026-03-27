import { describe, it, expect } from "vitest";
import {
  createHealthRequest,
  createCloseRequest,
  type HealthResponse,
  type CloseResponse,
  RUNTIME_VERSION,
} from "./index.js";

describe("schema round-trip", () => {
  it("serializes and deserializes a health request", () => {
    const req = createHealthRequest("rt-1");
    const json = JSON.stringify(req);
    const parsed = JSON.parse(json);

    expect(parsed.id).toBe("rt-1");
    expect(parsed.method).toBe("health");
  });

  it("serializes and deserializes a health response", () => {
    const res: HealthResponse = {
      id: "rt-1",
      result: { ok: true, version: RUNTIME_VERSION, hostMode: "node", runtimeId: "abc-123" },
    };
    const json = JSON.stringify(res);
    const parsed = JSON.parse(json) as HealthResponse;

    expect(parsed.id).toBe("rt-1");
    expect(parsed.result.ok).toBe(true);
    expect(parsed.result.version).toBe(RUNTIME_VERSION);
    expect(parsed.result.hostMode).toBe("node");
  });

  it("serializes and deserializes a close request", () => {
    const req = createCloseRequest("rt-2");
    const json = JSON.stringify(req);
    const parsed = JSON.parse(json);

    expect(parsed.id).toBe("rt-2");
    expect(parsed.method).toBe("close");
  });

  it("serializes and deserializes a close response", () => {
    const res: CloseResponse = {
      id: "rt-2",
      result: { closed: true },
    };
    const json = JSON.stringify(res);
    const parsed = JSON.parse(json) as CloseResponse;

    expect(parsed.result.closed).toBe(true);
  });
});
