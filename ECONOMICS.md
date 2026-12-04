# Color Wars Cast: economics

## 1. What one viewer costs

Where the numbers come from: Langfuse project `color-wars-cast`, session (broadcast) ids `d95b3c9e-fab4-46d2-9885-8dd0e18cb580` (Kore) and `f02835d7-8803-4e95-b04c-d4af5ed6fdef` (Puck).
Game: `r01-s01` (red `Bot 4` vs blue `Bot 1`). Voice: `Kore`. Persona: `Desire Walker`.

| Number | Value | Where I found it |
| --- | --- | --- |
| Lines in the broadcast | 17 | Langfuse: generations in the trace |
| Cost per line (average) | $0.0106 | Langfuse: trace cost / lines ($0.181 / 17) |
| Cost per game (one 2-minute broadcast) | $0.181 | Langfuse: the trace's total cost |
| Latency (update to first audio, average) | 847 ms | Langfuse: the generations' latency |
| Audio seconds per game | 152.5 s | Langfuse metadata `audioSeconds` |
| Cost per viewer-hour | $5.43 | Cost per game x (60 / game minutes) = $0.181 x 30 |

Which part costs the most: text in, audio in, text out (thinking) or audio out?
Input costs the most: $0.126 of the $0.181 game (about 70%), and audio in is the biggest input (35,564 audio tokens vs 25,725 text tokens). Each line, the model hears its own earlier lines again, so input grows as the game goes on.

## 2. Two voices or two personas

I compared: two voices, Kore and Puck, with the same persona, on the same game (Bot 4 vs Bot 1).

| | Option A: Kore | Option B: Puck |
| --- | --- | --- |
| Cost per game | $0.181 | $0.218 |
| Cost per line | $0.0106 | $0.0109 |
| Audio seconds per game | 152.5 | 156.4 |
| Latency (average) | 847 ms | 737 ms |
| Which sounded better, and why | Kore. It felt more appropriate for my calm, elegant commentator persona. | Puck answered faster, but felt less fitting for my persona. |

Which is cheaper? Which is better? Is the better one worth its cost?
Kore is cheaper: $0.181 per game vs $0.218, about 17% less, mostly because it spoke 17 lines instead of 20. Kore is also the better fit for my persona, so it is worth it: I get the voice I prefer at the lower cost. Puck is about 110 ms faster, but that does not make up for a higher cost and a weaker fit.

## 3. My price

Model (pick one): subscription.

| | Value |
| --- | --- |
| Price | $29.99 per month (Cast Pass, up to 4 viewer-hours of live commentary) |
| Cost to serve that unit | $21.72 |
| Gross margin = (price - cost) / price | 27.6% |

How I worked out the cost of one unit:
Assumption: a subscriber watches up to 4 hours of live commentary a month (about 120 two-minute games). This is my assumption, not a Langfuse number.
Cost: 4 hours x $5.43 per viewer-hour (Kore) = $21.72 per month.
Margin: ($29.99 - $21.72) / $29.99 = $8.27 / $29.99 = 27.6%.
The 4-hour cap matters: one live session per viewer costs real money, so unlimited viewing at this price could lose money.

Why a customer would pay this price:
It is like a sports streaming add-on: every game comes with its own live, emotional commentator who reacts to each big moment as it happens, with captions too.

### Pricing page (what a viewer sees)

**Cast Pass: $29.99/month.** Watch up to 4 hours of Color Wars games a month, each one called live by Desire Walker, with voice and captions, and cancel anytime.

## 4. One residual risk

Cost per line grows during a game, because the model hears all its earlier lines again as input. In my Kore run, the first line cost about $0.007 and the last about $0.017 (from the `[ai_calls]` log, which uses the same prices). So a longer game, or a chattier persona, costs more than my 2-minute numbers show, and heavy viewers could push the margin below zero. What I would do: keep the 4-hour cap, watch cost per game in Langfuse each week, and test shorter lines or a new live session partway through long games to stop input from piling up.
