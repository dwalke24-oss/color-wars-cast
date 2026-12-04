// @vitest-environment node
// traceLine() (Module 6, Step 4) with a fake Langfuse: no keys, no network.
import { AsyncLocalStorage } from "node:async_hooks";
import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { liveCost, liveTokens, type LiveUsageCounts } from "@/lib/ai/pricing";
import { traceLine } from "@/lib/cast/trace";
import type { TracedLine } from "@/lib/live/report";

type Recorded = {
  name: string;
  attributes: Record<string, unknown>;
  options: {
    asType?: string;
    startTime?: Date;
    parentSpanContext?: { traceId: string };
  };
  trace: Record<string, unknown>;
  endTime?: Date;
};

// The fake records each observation with the trace attributes around it.
const recorded: Recorded[] = [];
vi.mock("@langfuse/tracing", () => {
  const attributes = new AsyncLocalStorage<Record<string, unknown>>();
  return {
    propagateAttributes: <T>(params: Record<string, unknown>, fn: () => T) =>
      attributes.run({ ...attributes.getStore(), ...params }, fn),
    startObservation: (
      name: string,
      attrs: Record<string, unknown>,
      options: Recorded["options"],
    ) => {
      const entry: Recorded = {
        name,
        attributes: attrs,
        options,
        trace: { ...attributes.getStore() },
      };
      recorded.push(entry);
      return { end: (t?: Date) => void (entry.endTime = t) };
    },
    createTraceId: async (seed?: string) =>
      createHash("sha256")
        .update(seed ?? String(Math.random()))
        .digest("hex")
        .slice(0, 32),
  };
});

const usage: LiveUsageCounts = {
  promptTokenCount: 520,
  responseTokenCount: 150,
  thoughtsTokenCount: 40,
  promptTokensDetails: [
    { modality: "TEXT", tokenCount: 320 },
    { modality: "AUDIO", tokenCount: 200 },
  ],
  responseTokensDetails: [{ modality: "AUDIO", tokenCount: 150 }],
};

function tracedLine(broadcastId: string, line: number): TracedLine {
  return {
    broadcastId,
    gameId: "g7",
    line,
    kind: line === 1 ? "pregame" : "play",
    energy: line === 1 ? "EXCITED" : "HUGE",
    update: `[HUGE MOMENT, go wild] Bot 1 and Bot 2, line ${line}.`,
    transcript: "There it is!",
    usage,
    sentAt: "2026-12-01T10:00:00.000Z",
    firstAudioAt: "2026-12-01T10:00:00.700Z",
    endedAt: "2026-12-01T10:00:05.000Z",
    latencyMs: 700,
    audioSeconds: 4.3,
    model: "gemini-3.8-live",
    voice: "Kore",
    persona: "Desire Walker",
    tokens: liveTokens(usage),
    cost: liveCost(usage),
  };
}

describe("traceLine", () => {
  beforeEach(() => {
    recorded.length = 0;
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("sends nothing without Langfuse keys", async () => {
    vi.stubEnv("LANGFUSE_PUBLIC_KEY", "");
    vi.stubEnv("LANGFUSE_SECRET_KEY", "");
    await traceLine(tracedLine("b-1", 1));
    expect(recorded).toHaveLength(0);
  });

  describe("with keys", () => {
    beforeEach(() => {
      vi.stubEnv("LANGFUSE_PUBLIC_KEY", "pk-lf-test");
      vi.stubEnv("LANGFUSE_SECRET_KEY", "sk-lf-test");
    });

    it("sends one commentary-line generation with its fields", async () => {
      const line = tracedLine("b-1", 2);
      await traceLine(line);

      expect(recorded).toHaveLength(1);
      const g = recorded[0];
      expect(g.name).toBe("commentary-line");
      expect(g.options.asType).toBe("generation");
      expect(g.options.startTime).toEqual(new Date(line.sentAt));
      expect(g.endTime).toEqual(new Date(line.endedAt));
      expect(g.attributes).toMatchObject({
        model: "gemini-3.8-live",
        input: line.update,
        output: line.transcript,
        completionStartTime: new Date("2026-12-01T10:00:00.700Z"),
        usageDetails: line.tokens,
        costDetails: line.cost,
        metadata: {
          gameId: "g7",
          line: 2,
          energy: "HUGE",
          persona: "Desire Walker",
          voice: "Kore",
          latencyMs: 700,
          audioSeconds: 4.3,
        },
      });
      expect(g.trace).toEqual({ sessionId: "b-1", traceName: "broadcast" });
    });

    it("puts one broadcast in one trace, and a new broadcast in a new one", async () => {
      await traceLine(tracedLine("b-1", 1));
      await traceLine(tracedLine("b-1", 2));
      await traceLine(tracedLine("b-2", 1));

      const ids = recorded.map((r) => r.options.parentSpanContext?.traceId);
      expect(ids[0]).toBeTruthy();
      expect(ids[1]).toBe(ids[0]);
      expect(ids[2]).not.toBe(ids[0]);
      expect(recorded[2].trace.sessionId).toBe("b-2");
    });

    it("leaves out completionStartTime when no audio came", async () => {
      await traceLine({ ...tracedLine("b-1", 3), firstAudioAt: null });
      expect(recorded[0].attributes).not.toHaveProperty("completionStartTime");
    });
  });
});
