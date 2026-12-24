import { nextRandom } from "../src/sim/random.ts";
import { idleBot, plannerBot, run, scatterBot, type Bot } from "./bots.ts";

export function winRate(make: (seed: number) => Bot, games: number) {
  let wins = 0;
  let days = 0;
  const reasons: Record<string, number> = {};
  for (let seed = 1; seed <= games; seed++) {
    const g = run(seed, make(seed));
    if (g.outcome === "won") wins++;
    days += g.hour / 24;
    const why = `${g.outcome}: ${g.reason}`;
    reasons[why] = (reasons[why] ?? 0) + 1;
  }
  return { wins: wins / games, days: days / games, reasons };
}
export const seeded = (seed: number) => {
  let state = seed * 7919;
  return () => {
    const [value, next] = nextRandom(state);
    state = next;
    return value;
  };
};
export const PLAYERS: Record<string, (seed: number) => Bot> = {
  idle: () => idleBot,
  scatter: (seed) => scatterBot(seeded(seed)),
  planner: () => plannerBot,
};
if (process.argv[1]?.endsWith("balance.ts"))
  for (const [name, make] of Object.entries(PLAYERS)) console.log(name, winRate(make, 100));
