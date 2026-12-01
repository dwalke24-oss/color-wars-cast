// Module 6, Step 2: what the live commentator is told. Each time it finishes
// a line, the app sums up what happened since (lib/cast/events.ts) and sends
// this text to the commentator, who answers it out loud.
//
// Rules (specs/module-6/spec.md section 1):
// - Start with the energy tag, then plain English. At most 60 words, no JSON.
// - Name both players every time. Give the score only when showScore is true.
// - Pick the best one or two facts. With nothing new, tell a story from the state.
// - Rotate the wording with update.line, so two lines in a row start differently.
// - No spoilers: only "final" and "postgame" may say who won.
import {
  ENERGY_TAGS,
  type LiveState,
  type LiveUpdate,
} from "@/lib/cast/events";
import type { Side, Standing } from "@/lib/cast/types";

const MAX_WORDS = 60;
/** At most this many facts per update, so it stays short. */
const MAX_FACTS = 2;

/** Picks one of the options by line number, so the next line picks another. */
function pick<T>(options: T[], line: number): T {
  const n = options.length;
  return options[((line % n) + n) % n];
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const otherSide = (side: Side): Side => (side === "red" ? "blue" : "red");
const nameOf = (state: LiveState, side: Side) =>
  side === "red" ? state.red : state.blue;
const wordCount = (text: string) =>
  text.trim().split(/\s+/).filter(Boolean).length;

/** "Ada ahead by 4", "Bo ahead by 2" or "level", for a gap of red minus blue. */
function gapPhrase(state: LiveState, gap: number) {
  if (gap > 0) return `${state.red} ahead by ${gap}`;
  if (gap < 0) return `${state.blue} ahead by ${-gap}`;
  return "level";
}

/** "Ada gains 12", "Ada loses 3" or "Ada holds steady". */
function gainPhrase(name: string, n: number) {
  if (n > 0) return `${name} gains ${n}`;
  if (n < 0) return `${name} loses ${-n}`;
  return `${name} holds steady`;
}

function scoreSentence(state: LiveState, line: number) {
  const { red, blue } = state;
  const r = state.score.red;
  const b = state.score.blue;
  return pick(
    [
      `Score: ${red} ${r}, ${blue} ${b}.`,
      `On the board it is ${red} ${r}, ${blue} ${b}.`,
      `That makes it ${r} for ${red} and ${b} for ${blue}.`,
    ],
    line,
  );
}

function seeded(name: string, s: Standing | null) {
  return s
    ? `Seed ${s.rank} ${name} (${s.w}-${s.d}-${s.l}, ${plural(s.points, "point")})`
    : `${name} (no record yet)`;
}

function pregame(update: LiveUpdate, state: LiveState) {
  const red = seeded(state.red, state.stakes.red);
  const blue = seeded(state.blue, state.stakes.blue);
  const intro = pick(
    [
      `${red} takes red. ${blue} takes blue.`,
      `On red, ${red}. On blue, ${blue}.`,
      `Tonight it is ${red} on red against ${blue} on blue.`,
    ],
    update.line,
  );
  const r = state.stakes.red;
  const b = state.stakes.blue;
  if (!r || !b || r.rank === b.rank) return intro;
  const top = r.rank < b.rank ? state.red : state.blue;
  return `${intro} ${top} is the higher seed, and standings points are on the line.`;
}

function start(update: LiveUpdate, state: LiveState) {
  const { red, blue } = state;
  return pick(
    [
      `We are under way: ${red} on red, ${blue} on blue.`,
      `And they are off! ${red} and ${blue} start painting.`,
      `First moves are in for ${red} and ${blue}.`,
    ],
    update.line,
  );
}

/** The game is over: who won, from the official result on the last turn. */
function final(update: LiveUpdate, state: LiveState) {
  const winner = state.result?.winner;
  if (winner === "red" || winner === "blue") {
    const w = nameOf(state, winner);
    const l = nameOf(state, otherSide(winner));
    return pick(
      [
        `That is the game! ${w} beats ${l}.`,
        `It is over, and ${w} wins against ${l}!`,
        `Final turn, and ${w} has done it against ${l}!`,
      ],
      update.line,
    );
  }
  if (winner === "draw")
    return `The game is over, and ${state.red} and ${state.blue} finish level: a draw!`;
  return `The game is over between ${state.red} and ${state.blue}.`;
}

/** The wrap-up: the result, and one fact about how the game went. */
function postgame(update: LiveUpdate, state: LiveState) {
  const winner = state.result?.winner;
  const result =
    winner === "red" || winner === "blue"
      ? `${nameOf(state, winner)} won it against ${nameOf(state, otherSide(winner))}.`
      : winner === "draw"
        ? `${state.red} and ${state.blue} shared it, a draw.`
        : `That was ${state.red} against ${state.blue}.`;
  const facts: string[] = [];
  if (state.biggestSwing)
    facts.push(
      `The biggest swing was ${plural(state.biggestSwing.amount, "square")} for ${nameOf(state, state.biggestSwing.side)}.`,
    );
  if (state.leadChanges > 0)
    facts.push(`The lead changed ${plural(state.leadChanges, "time")}.`);
  if (state.longestLead)
    facts.push(
      `${nameOf(state, state.longestLead.side)} led for ${state.longestLead.turns} turns in a row at best.`,
    );
  const fact = facts.length > 0 ? ` ${pick(facts, update.line)}` : "";
  return `Wrapping up: ${result}${fact}`;
}

// --- During play: the facts, in order of how big they are -------------------

function comebackFact(update: LiveUpdate, state: LiveState) {
  const c = update.comeback!;
  const n = nameOf(state, c.side);
  const o = nameOf(state, otherSide(c.side));
  return pick(
    [
      `What a comeback! ${n} was ${plural(c.behind, "square")} behind and now leads ${o}.`,
      `From ${c.behind} squares down, ${n} is now in front of ${o}!`,
      `Back from the dead: ${n} trailed ${o} by ${c.behind} and now leads.`,
    ],
    update.line,
  );
}

function leadFact(update: LiveUpdate, state: LiveState) {
  const changes = update.leadChanges;
  const side = changes[changes.length - 1].side;
  const n = nameOf(state, side);
  const o = nameOf(state, otherSide(side));
  if (changes.length > 1)
    return pick(
      [
        `Back and forth! The lead changed ${changes.length} times, and ${n} is in front of ${o} now.`,
        `Lead swapped ${changes.length} times since we looked, and ${n} holds it over ${o}.`,
      ],
      update.line,
    );
  return pick(
    [
      `New leader: ${n} moves ahead of ${o}.`,
      `The lead flips to ${n}, with ${o} now chasing.`,
      `${n} takes the lead from ${o}.`,
    ],
    update.line,
  );
}

function swingFact(update: LiveUpdate, state: LiveState) {
  const s = update.swing!;
  const n = nameOf(state, s.side);
  const o = nameOf(state, otherSide(s.side));
  return pick(
    [
      `A ${s.amount}-square swing toward ${n}, and ${o} has to answer.`,
      `Look at ${n}: the gap moves ${plural(s.amount, "square")} against ${o} in a few turns.`,
      `Big run by ${n}, a ${s.amount}-square swing on ${o}.`,
    ],
    update.line,
  );
}

function clashFact(update: LiveUpdate, state: LiveState) {
  const parts: string[] = [];
  if (update.flipped > 0)
    parts.push(`${plural(update.flipped, "square")} changed color`);
  if (update.bombs > 0)
    parts.push(
      `${update.bombs === 1 ? "a bomb" : `${update.bombs} bombs`} went off`,
    );
  const what = parts.join(" and ");
  return pick(
    [
      `Contact! ${what} between ${state.red} and ${state.blue}.`,
      `Trading blows, ${state.red} and ${state.blue}: ${what}.`,
      `Between ${state.red} and ${state.blue}, ${what}.`,
    ],
    update.line,
  );
}

function gainedFact(update: LiveUpdate, state: LiveState) {
  const red = gainPhrase(state.red, update.gained.red);
  const blue = gainPhrase(state.blue, update.gained.blue);
  const then = gapPhrase(state, update.gapThen);
  const now = gapPhrase(state, state.score.red - state.score.blue);
  return pick(
    [
      `Since the last look, ${red} and ${blue}. It was ${then}, now ${now}.`,
      `Gap check: it was ${then}, now ${now}, as ${red} and ${blue}.`,
      `Steady work here. ${red}, ${blue}, and it is ${now}.`,
    ],
    update.line,
  );
}

/** With nothing new: a story from the running stats. */
function storyFact(update: LiveUpdate, state: LiveState) {
  const { red, blue } = state;
  const stories: string[] = [];
  if (state.stalled) {
    const n = nameOf(state, state.stalled.side);
    const o = nameOf(state, otherSide(state.stalled.side));
    stories.push(
      `${n} has not added a square in ${state.stalled.turns} turns, while ${o} keeps going.`,
    );
  }
  const m = state.momentum;
  if (m.red !== m.blue) {
    const ahead = m.red > m.blue ? red : blue;
    stories.push(
      `Momentum is with ${ahead}: lately ${red} has ${m.red} new squares, ${blue} ${m.blue}.`,
    );
  }
  if (state.longestLead)
    stories.push(
      `The longest lead so far is ${state.longestLead.turns} turns, by ${nameOf(state, state.longestLead.side)} over ${nameOf(state, otherSide(state.longestLead.side))}.`,
    );
  if (state.biggestSwing)
    stories.push(
      `Remember the biggest swing so far: ${state.biggestSwing.amount} squares, ${nameOf(state, state.biggestSwing.side)} against ${nameOf(state, otherSide(state.biggestSwing.side))}.`,
    );
  if (state.leadChanges > 0)
    stories.push(
      `So far the lead has changed ${plural(state.leadChanges, "time")} between ${red} and ${blue}.`,
    );
  stories.push(
    `About ${state.painted}% of the board is painted, and ${red} and ${blue} fight for the rest.`,
  );
  const toGo = state.lastTurn - state.turn;
  if (toGo > 0)
    stories.push(
      `${plural(toGo, "turn")} to go for ${red} and ${blue}, and every square counts.`,
    );
  return pick(stories, update.line);
}

/** What is new since the last update, biggest first (may be empty). */
function news(update: LiveUpdate, state: LiveState) {
  const facts: string[] = [];
  if (update.comeback) facts.push(comebackFact(update, state));
  // A comeback already says who leads now.
  else if (update.leadChanges.length > 0) facts.push(leadFact(update, state));
  if (update.swing) facts.push(swingFact(update, state));
  if (update.flipped > 0 || update.bombs > 0)
    facts.push(clashFact(update, state));
  if (update.gained.red !== 0 || update.gained.blue !== 0)
    facts.push(gainedFact(update, state));
  return facts;
}

/**
 * One short update about `update`, in plain English, starting with its
 * energy tag. Uses only `update` and `state` (what has happened so far).
 */
export function describeUpdate(update: LiveUpdate, state: LiveState): string {
  let facts: string[];
  switch (update.kind) {
    case "pregame":
      facts = [pregame(update, state)];
      break;
    case "start":
      // The start or the final can cover a few turns: add the biggest news.
      facts = [start(update, state), ...news(update, state)];
      break;
    case "final":
      facts = [final(update, state), ...news(update, state)];
      break;
    case "postgame":
      facts = [postgame(update, state)];
      break;
    default:
      // With nothing new, a story from the running stats fills in.
      facts = [...news(update, state), storyFact(update, state)];
  }
  // The swing number always goes in: if the cap cut it, it takes the last slot.
  const swing = update.swing ? swingFact(update, state) : null;
  const kept = facts.slice(0, MAX_FACTS);
  if (swing && facts.includes(swing) && !kept.includes(swing))
    kept[kept.length - 1] = swing;
  facts = kept;
  const score = update.showScore ? [scoreSentence(state, update.line)] : [];
  const build = () =>
    [ENERGY_TAGS[update.energy], ...facts, ...score].join(" ");
  // Keep it short: drop the second fact if it runs long.
  while (wordCount(build()) > MAX_WORDS && facts.length > 1) facts.pop();
  return build();
}
