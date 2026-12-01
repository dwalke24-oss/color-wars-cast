// @vitest-environment node
// describeUpdate(): what the live commentator is told (Module 6, Step 2).
import { describe, expect, it } from "vitest";
import { describeUpdate } from "@/lib/cast/describe";
import {
  ENERGY_TAGS,
  postgameUpdate,
  pregameUpdate,
  stateAt,
  summarizeSince,
  type LiveState,
  type LiveUpdate,
} from "@/lib/cast/events";
import { listGames, loadGame } from "@/lib/cast/game";

const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
/** The first three words after the energy tag. */
const opening = (s: string) =>
  s
    .replace(/^\[[^\]]*\]\s*/, "")
    .split(/\s+/)
    .slice(0, 3)
    .join(" ");
const RESULT_WORDS = /\bwins?\b|\bwon\b|\bfinal\b|\bbeats?\b/i;
/** True when `name` is in `text`, so "Bot 1" does not match "Bot 10". */
const names = (text: string, name: string) =>
  new RegExp(`${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?!\\d)`).test(
    text,
  );

function update(overrides: Partial<LiveUpdate> = {}): LiveUpdate {
  return {
    kind: "play",
    line: 4,
    showScore: false,
    fromTurn: 100,
    turn: 150,
    energy: "CALM",
    gained: { red: 0, blue: 0 },
    gapThen: 0,
    leadChanges: [],
    swing: null,
    comeback: null,
    flipped: 0,
    bombs: 0,
    ...overrides,
  };
}

function state(overrides: Partial<LiveState> = {}): LiveState {
  return {
    red: "Ada",
    blue: "Bo",
    turn: 150,
    lastTurn: 400,
    score: { red: 777, blue: 555 },
    leader: "red",
    trend: 0,
    stakes: { red: null, blue: null },
    painted: 40,
    leadChanges: 0,
    longestLead: null,
    biggestSwing: null,
    momentum: { red: 0, blue: 0 },
    stalled: null,
    ...overrides,
  };
}

/** Checks the rules every update must follow. */
function expectGoodUpdate(text: string, u: LiveUpdate, s: LiveState) {
  const label = `${u.kind} line ${u.line}: ${text}`;
  expect(text.startsWith(ENERGY_TAGS[u.energy] + " "), label).toBe(true);
  expect(words(text), label).toBeLessThanOrEqual(60);
  expect(text.replace(/^\[[^\]]*\]/, ""), label).not.toMatch(/[{}[\]]/);
  expect(names(text, s.red), `${label}: names red`).toBe(true);
  expect(names(text, s.blue), `${label}: names blue`).toBe(true);
  if (u.swing) expect(text, label).toContain(String(u.swing.amount));
  if (u.showScore) {
    expect(text, label).toContain(String(s.score.red));
    expect(text, label).toContain(String(s.score.blue));
  }
  if (u.kind !== "final" && u.kind !== "postgame")
    expect(text, `${label}: no result yet`).not.toMatch(RESULT_WORDS);
}

describe("describeUpdate", () => {
  it("starts with the energy tag for each energy", () => {
    for (const energy of ["CALM", "EXCITED", "HUGE"] as const) {
      const text = describeUpdate(update({ energy }), state());
      expect(text.startsWith(ENERGY_TAGS[energy] + " ")).toBe(true);
    }
  });

  it("gives the score only when showScore is true", () => {
    const quiet = describeUpdate(update({ showScore: false }), state());
    expect(quiet).not.toContain("777");
    expect(quiet).not.toContain("555");
    const scored = describeUpdate(update({ showScore: true }), state());
    expect(scored).toContain("777");
    expect(scored).toContain("555");
  });

  it("gives the pre-game records and stakes, or says a player has none", () => {
    const s = state({
      turn: 0,
      stakes: {
        red: { rank: 3, points: 21, w: 7, d: 0, l: 2 },
        blue: { rank: 6, points: 15, w: 5, d: 0, l: 4 },
      },
    });
    const text = describeUpdate(update({ kind: "pregame", line: 1 }), s);
    expect(text).toContain("7-0-2");
    expect(text).toContain("21 points");
    expect(text).toContain("5-0-4");
    expect(text).toContain("Seed 3");
    expect(text).not.toMatch(RESULT_WORDS);

    const unknown = describeUpdate(
      update({ kind: "pregame", line: 1 }),
      state({ turn: 0 }),
    );
    expect(unknown).toContain("no record yet");
    expect(unknown).toContain("Ada");
    expect(unknown).toContain("Bo");
  });

  it("says who took the lead, the comeback, and the swing with its number", () => {
    const lead = describeUpdate(
      update({ energy: "EXCITED", leadChanges: [{ turn: 120, side: "blue" }] }),
      state(),
    );
    expect(lead).toMatch(/Bo/);
    expect(lead).toMatch(/lead|leader|ahead/i);

    const comeback = describeUpdate(
      update({
        energy: "HUGE",
        comeback: { side: "blue", behind: 23 },
        leadChanges: [{ turn: 140, side: "blue" }],
        swing: { side: "blue", amount: 31 },
      }),
      state(),
    );
    expect(comeback).toContain("23");
    expect(comeback).toContain("31");
  });

  it("mentions flipped squares and bombs", () => {
    const text = describeUpdate(
      update({ energy: "EXCITED", flipped: 12, bombs: 2 }),
      state(),
    );
    expect(text).toContain("12 squares changed color");
    expect(text).toContain("2 bombs");
  });

  it("tells a story from the running stats when nothing is new", () => {
    const s = state({ stalled: { side: "blue", turns: 60 } });
    const stories = new Set(
      [1, 2, 3, 4, 5].map((line) => describeUpdate(update({ line }), s)),
    );
    expect(stories.size).toBeGreaterThan(1);
    expect([...stories].some((t) => t.includes("60 turns"))).toBe(true);
  });

  it("starts two lines in a row differently, for the same kind of update", () => {
    const kinds: Partial<LiveUpdate>[] = [
      { kind: "pregame" },
      { kind: "start" },
      { gained: { red: 9, blue: 4 } },
      { leadChanges: [{ turn: 120, side: "red" }] },
      { swing: { side: "red", amount: 14 } },
      { flipped: 5 },
      {},
    ];
    for (const k of kinds)
      for (let line = 1; line < 12; line++) {
        const a = describeUpdate(update({ ...k, line }), state());
        const b = describeUpdate(update({ ...k, line: line + 1 }), state());
        expect(opening(a), `${a} / ${b}`).not.toBe(opening(b));
      }
  });

  it("says who won only in the final and the wrap-up, and handles a draw", () => {
    const end = state({
      turn: 400,
      result: { winner: "blue", reason: "territory", territory: null },
    });
    const final = describeUpdate(
      update({ kind: "final", showScore: true }),
      end,
    );
    expect(final).toMatch(/over|wins|beats|done it/i);
    expect(final).toContain("777");
    const wrap = describeUpdate(
      update({ kind: "postgame", showScore: true }),
      end,
    );
    expect(wrap).toMatch(/Bo won it against Ada/);

    const draw = describeUpdate(
      update({ kind: "final", showScore: true }),
      state({
        result: { winner: "draw", reason: "territory", territory: null },
      }),
    );
    expect(draw).toMatch(/draw/i);
  });

  it("follows every rule across a whole broadcast of all 45 class games", async () => {
    for (const summary of listGames()) {
      const game = await loadGame(summary.id);
      const last = game.turns.length - 1;
      let line = 1;
      const said: string[] = [];
      const say = (u: LiveUpdate, i: number) => {
        const s = stateAt(game, i);
        const text = describeUpdate(u, s);
        expectGoodUpdate(text, u, s);
        said.push(text);
      };
      say(pregameUpdate(game), 0);
      let from = 0;
      for (const to of [0, 40, 110, 200, 330, 470, 600, 760, 900, 1040, last]) {
        const at = Math.min(to, last);
        if (at < from || (at === from && at !== 0)) continue;
        say(summarizeSince(game, from, at, ++line), at);
        from = at;
      }
      say(postgameUpdate(game, ++line), last);
      for (let k = 1; k < said.length; k++)
        expect(opening(said[k]), `${game.id}: ${said[k]}`).not.toBe(
          opening(said[k - 1]),
        );
    }
  }, 60_000);
});
