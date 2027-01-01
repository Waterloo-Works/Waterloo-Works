import assert from "node:assert/strict";
import { Script } from "node:vm";

// A test's own timeout cannot fire while one pattern or loop is still running, so a stuck reader would hold the
// computer for as long as it likes. A script's timeout interrupts both.
export function withinLimit<T>(run: () => T, seconds: number): T {
  const shared = globalThis as { limitedRun?: () => void };
  let result: T | undefined;
  shared.limitedRun = () => { result = run(); };
  try { new Script("limitedRun()").runInThisContext({ timeout: seconds * 1000 }); } finally { delete shared.limitedRun; }
  return result as T;
}

// Processor time in milliseconds, because clock time also counts the wait for a busy computer.
export function processorTime(run: () => unknown, seconds: number) {
  const before = process.cpuUsage();
  withinLimit(run, seconds);
  const { user, system } = process.cpuUsage(before);
  return (user + system) / 1000;
}

// Four times the text may cost up to eight times as much. Rereading the rest of a line from each start costs sixteen.
// Anything under 4 ms is too short to measure and counts as 4.
export function assertGrowsWithLength(run: (length: number) => unknown, length: number, name: string) {
  const least = (size: number) => Math.min(...[1, 2, 3].map(() => processorTime(() => run(size), 10)));
  const short = Math.max(least(length), 4), long = least(length * 4);
  assert.ok(long < short * 8, `${name}: ${short.toFixed(1)} ms became ${long.toFixed(1)} ms at four times the length`);
}
