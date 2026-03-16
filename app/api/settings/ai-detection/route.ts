import { NextRequest, NextResponse } from "next/server";
import { readSettings, writeSettings } from "@/lib/settings";
import { DEFAULT_WEIGHTS, DEFAULT_COMMIT_WEIGHTS, DEFAULT_THRESHOLDS } from "@/lib/ai/scorer";
import { logger } from "@/lib/logger";

function isInRange(v: unknown, min: number, max: number): v is number {
  return typeof v === "number" && !Number.isNaN(v) && v >= min && v <= max;
}

function mergeWithDefaults(aiSmells: Record<string, unknown> | undefined) {
  const raw = aiSmells ?? {};
  const codeWeights = { ...DEFAULT_WEIGHTS };
  for (const key of Object.keys(DEFAULT_WEIGHTS) as (keyof typeof DEFAULT_WEIGHTS)[]) {
    if (isInRange(raw[key], 0, 1)) {
      codeWeights[key] = raw[key];
    }
  }

  const commitWeights = { ...DEFAULT_COMMIT_WEIGHTS };
  const rawCommit = (raw.commitWeights ?? {}) as Record<string, unknown>;
  for (const key of Object.keys(DEFAULT_COMMIT_WEIGHTS) as (keyof typeof DEFAULT_COMMIT_WEIGHTS)[]) {
    if (isInRange(rawCommit[key], 0, 1)) {
      commitWeights[key] = rawCommit[key];
    }
  }

  const thresholds = { ...DEFAULT_THRESHOLDS };
  const rawThresholds = (raw.thresholds ?? {}) as Record<string, unknown>;
  for (const key of Object.keys(DEFAULT_THRESHOLDS) as (keyof typeof DEFAULT_THRESHOLDS)[]) {
    if (isInRange(rawThresholds[key], 0, 1)) {
      thresholds[key] = rawThresholds[key];
    }
  }

  const activeRepoThreshold =
    typeof raw.activeRepoThreshold === "number" &&
    !Number.isNaN(raw.activeRepoThreshold) &&
    raw.activeRepoThreshold >= 1
      ? Math.floor(raw.activeRepoThreshold)
      : 5;

  return { ...codeWeights, commitWeights, thresholds, activeRepoThreshold };
}

export async function GET() {
  const start = Date.now();
  logger.info("Request start", { route: "settings/ai-detection", method: "GET" });
  try {
    const settings = await readSettings();
    const merged = mergeWithDefaults(settings.aiSmells as Record<string, unknown> | undefined);
    logger.info("Request complete", { route: "settings/ai-detection", method: "GET", durationMs: Date.now() - start });
    return NextResponse.json(merged);
  } catch (error) {
    logger.error("Request error", { route: "settings/ai-detection", method: "GET", durationMs: Date.now() - start, stack_trace: error instanceof Error ? error.stack : undefined });
    return NextResponse.json({ error: "Failed to read settings" }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  const start = Date.now();
  logger.info("Request start", { route: "settings/ai-detection", method: "PUT" });
  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ error: "Invalid body" }, { status: 400 });
    }

    const data = body as Record<string, unknown>;

    // Validate code weights (0–1 range)
    const codeWeightKeys = Object.keys(DEFAULT_WEIGHTS) as (keyof typeof DEFAULT_WEIGHTS)[];
    for (const key of codeWeightKeys) {
      if (key in data && !isInRange(data[key], 0, 1)) {
        return NextResponse.json({ error: `${key} must be between 0 and 1` }, { status: 400 });
      }
    }

    // Validate commit weights (0–1 range)
    if ("commitWeights" in data) {
      if (
        data.commitWeights === null ||
        typeof data.commitWeights !== "object" ||
        Array.isArray(data.commitWeights)
      ) {
        return NextResponse.json({ error: "commitWeights must be an object" }, { status: 400 });
      }
      const cw = data.commitWeights as Record<string, unknown>;
      for (const key of Object.keys(DEFAULT_COMMIT_WEIGHTS) as (keyof typeof DEFAULT_COMMIT_WEIGHTS)[]) {
        if (key in cw && !isInRange(cw[key], 0, 1)) {
          return NextResponse.json({ error: `commitWeights.${key} must be between 0 and 1` }, { status: 400 });
        }
      }
    }

    // Validate thresholds (0–1 range, ascending order)
    if ("thresholds" in data) {
      if (
        data.thresholds === null ||
        typeof data.thresholds !== "object" ||
        Array.isArray(data.thresholds)
      ) {
        return NextResponse.json({ error: "thresholds must be an object" }, { status: 400 });
      }
      const t = data.thresholds as Record<string, unknown>;
      for (const key of Object.keys(DEFAULT_THRESHOLDS) as (keyof typeof DEFAULT_THRESHOLDS)[]) {
        if (key in t && !isInRange(t[key], 0, 1)) {
          return NextResponse.json({ error: `thresholds.${key} must be between 0 and 1` }, { status: 400 });
        }
      }
      const merged = { ...DEFAULT_THRESHOLDS, ...t } as typeof DEFAULT_THRESHOLDS;
      if (merged.humanMax > merged.mixedMax || merged.mixedMax > merged.aiAssistedMax) {
        return NextResponse.json(
          { error: "Thresholds must be in order: humanMax <= mixedMax <= aiAssistedMax" },
          { status: 400 },
        );
      }
    }

    if (
      "activeRepoThreshold" in data &&
      (!Number.isInteger(data.activeRepoThreshold) || (data.activeRepoThreshold as number) < 1)
    ) {
      return NextResponse.json({ error: "activeRepoThreshold must be a positive integer" }, { status: 400 });
    }

    // Build aiSmells to save
    const aiSmells: Record<string, unknown> = {};
    for (const key of codeWeightKeys) {
      if (key in data) aiSmells[key] = data[key];
    }
    if ("commitWeights" in data) aiSmells.commitWeights = data.commitWeights;
    if ("thresholds" in data) aiSmells.thresholds = data.thresholds;
    if ("activeRepoThreshold" in data) aiSmells.activeRepoThreshold = data.activeRepoThreshold;

    const settings = await readSettings();
    settings.aiSmells = aiSmells as typeof settings.aiSmells;
    await writeSettings(settings);

    const merged = mergeWithDefaults(settings.aiSmells as Record<string, unknown> | undefined);
    logger.info("Request complete", { route: "settings/ai-detection", method: "PUT", durationMs: Date.now() - start });
    return NextResponse.json(merged);
  } catch (error) {
    logger.error("Request error", { route: "settings/ai-detection", method: "PUT", durationMs: Date.now() - start, stack_trace: error instanceof Error ? error.stack : undefined });
    return NextResponse.json({ error: "Failed to save settings" }, { status: 500 });
  }
}
