import { NextRequest } from "next/server";

jest.mock("@/lib/logger", () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), flush: jest.fn() },
}));

const mockReadSettings = jest.fn();
const mockWriteSettings = jest.fn();

jest.mock("@/lib/settings", () => ({
  readSettings: (...args: unknown[]) => mockReadSettings(...args),
  writeSettings: (...args: unknown[]) => mockWriteSettings(...args),
}));

import { GET, PUT } from "@/app/api/settings/ai-detection/route";

function makePutRequest(body: Record<string, unknown>) {
  return new NextRequest("http://localhost:3000/api/settings/ai-detection", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  mockWriteSettings.mockResolvedValue(undefined);
});

// ── GET /api/settings/ai-detection ───────────────────────────

describe("GET /api/settings/ai-detection", () => {
  it("returns defaults when no settings exist", async () => {
    mockReadSettings.mockResolvedValue({});
    const res = await GET();
    expect(res.status).toBe(200);
    const body = await res.json();
    // Code weight defaults
    expect(body.verboseNaming).toBe(0.09);
    expect(body.formalDocumentation).toBe(0.10);
    // Commit weight defaults
    expect(body.commitWeights.aiStylePhrasing).toBe(0.15);
    expect(body.commitWeights.explicitAiMention).toBe(0.40);
    // Threshold defaults
    expect(body.thresholds.humanMax).toBe(0.30);
    expect(body.thresholds.mixedMax).toBe(0.50);
    expect(body.thresholds.aiAssistedMax).toBe(0.70);
    // Active repo threshold default
    expect(body.activeRepoThreshold).toBe(5);
  });

  it("returns merged config when partial settings exist", async () => {
    mockReadSettings.mockResolvedValue({
      aiSmells: {
        verboseNaming: 0.25,
        commitWeights: { aiStylePhrasing: 0.30 },
        thresholds: { humanMax: 0.20 },
        activeRepoThreshold: 10,
      },
    });
    const res = await GET();
    const body = await res.json();
    expect(body.verboseNaming).toBe(0.25);
    expect(body.formalDocumentation).toBe(0.10); // default
    expect(body.commitWeights.aiStylePhrasing).toBe(0.30);
    expect(body.commitWeights.explicitAiMention).toBe(0.40); // default
    expect(body.thresholds.humanMax).toBe(0.20);
    expect(body.thresholds.mixedMax).toBe(0.50); // default
    expect(body.activeRepoThreshold).toBe(10);
  });
});

// ── PUT /api/settings/ai-detection ───────────────────────────

describe("PUT /api/settings/ai-detection", () => {
  it("saves and returns config", async () => {
    mockReadSettings.mockResolvedValue({});
    const req = makePutRequest({
      verboseNaming: 0.20,
      commitWeights: { aiStylePhrasing: 0.25 },
      thresholds: { humanMax: 0.25, mixedMax: 0.45, aiAssistedMax: 0.65 },
      activeRepoThreshold: 8,
    });
    const res = await PUT(req);
    expect(res.status).toBe(200);
    expect(mockWriteSettings).toHaveBeenCalledTimes(1);
    const body = await res.json();
    expect(body.verboseNaming).toBe(0.20);
    expect(body.commitWeights.aiStylePhrasing).toBe(0.25);
    expect(body.thresholds.humanMax).toBe(0.25);
    expect(body.activeRepoThreshold).toBe(8);
  });

  it("rejects non-numeric weights", async () => {
    mockReadSettings.mockResolvedValue({});
    const req = makePutRequest({ verboseNaming: "bad" });
    const res = await PUT(req);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toContain("must be between 0 and 1");
  });

  it("rejects out-of-range weights", async () => {
    mockReadSettings.mockResolvedValue({});
    const req = makePutRequest({ verboseNaming: -0.5 });
    const res = await PUT(req);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toContain("must be between 0 and 1");
  });

  it("rejects thresholds out of order", async () => {
    mockReadSettings.mockResolvedValue({});
    const req = makePutRequest({
      thresholds: { humanMax: 0.80, mixedMax: 0.50, aiAssistedMax: 0.70 },
    });
    const res = await PUT(req);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toContain("order");
  });

  it("rejects non-numeric commit weights", async () => {
    mockReadSettings.mockResolvedValue({});
    const req = makePutRequest({ commitWeights: { aiStylePhrasing: "bad" } });
    const res = await PUT(req);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toContain("must be between 0 and 1");
  });

  it("rejects non-integer activeRepoThreshold", async () => {
    mockReadSettings.mockResolvedValue({});
    const req = makePutRequest({ activeRepoThreshold: "bad" });
    const res = await PUT(req);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toContain("positive integer");
  });

  it("rejects fractional activeRepoThreshold", async () => {
    mockReadSettings.mockResolvedValue({});
    const req = makePutRequest({ activeRepoThreshold: 2.5 });
    const res = await PUT(req);
    expect(res.status).toBe(400);
  });

  it("rejects null commitWeights", async () => {
    mockReadSettings.mockResolvedValue({});
    const req = makePutRequest({ commitWeights: null });
    const res = await PUT(req);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toContain("commitWeights must be an object");
  });

  it("rejects array commitWeights", async () => {
    mockReadSettings.mockResolvedValue({});
    const req = makePutRequest({ commitWeights: [1, 2, 3] });
    const res = await PUT(req);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toContain("commitWeights must be an object");
  });

  it("rejects null thresholds", async () => {
    mockReadSettings.mockResolvedValue({});
    const req = makePutRequest({ thresholds: null });
    const res = await PUT(req);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toContain("thresholds must be an object");
  });

  it("rejects array thresholds", async () => {
    mockReadSettings.mockResolvedValue({});
    const req = makePutRequest({ thresholds: [0.3, 0.5, 0.7] });
    const res = await PUT(req);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toContain("thresholds must be an object");
  });
});
