// Module 6, Step 4: send each commentator line to Langfuse, so you can see
// what the commentator costs. The app calls traceLine() on the server after
// every line, with its tokens, cost and timing in `line`, and sends (flushes)
// to Langfuse after it.
//
// The rules are in specs/module-6/spec.md, section 3:
// - No Langfuse keys: send nothing.
// - One trace per broadcast, named "broadcast", with the broadcast id as its
//   session id.
// - One "commentary-line" generation per line, with the model, what the
//   commentator was told and said, its tokens, cost, latency and metadata.
// - Do not flush here: the app does it after the reply.
import { propagateAttributes, startObservation } from "@langfuse/tracing";
import { isLangfuseConfigured, traceParent } from "@/lib/ai/langfuse";
import type { TracedLine } from "@/lib/live/report";

export async function traceLine(line: TracedLine): Promise<void> {
  if (!isLangfuseConfigured()) return;

  // The same broadcast id always gives the same trace, so every line of one
  // broadcast lands in one trace, even when they come in different requests.
  const parentSpanContext = await traceParent(line.broadcastId);

  propagateAttributes(
    { sessionId: line.broadcastId, traceName: "broadcast" },
    () => {
      const generation = startObservation(
        "commentary-line",
        {
          model: line.model,
          input: line.update,
          output: line.transcript,
          // Langfuse shows startTime to completionStartTime as the latency.
          ...(line.firstAudioAt
            ? { completionStartTime: new Date(line.firstAudioAt) }
            : {}),
          usageDetails: line.tokens,
          costDetails: line.cost,
          metadata: {
            gameId: line.gameId,
            line: line.line,
            energy: line.energy,
            persona: line.persona,
            voice: line.voice,
            latencyMs: line.latencyMs,
            audioSeconds: line.audioSeconds,
          },
        },
        {
          asType: "generation",
          startTime: new Date(line.sentAt),
          parentSpanContext,
        },
      );
      generation.end(new Date(line.endedAt));
    },
  );
}
