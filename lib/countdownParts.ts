import type { Countdown } from "./useCountdown";

export type Unit = "days" | "hours" | "minutes" | "seconds";

export interface CountdownPart {
  unit: Unit;
  digits: number[];
}

const UNITS: readonly Unit[] = ["days", "hours", "minutes", "seconds"];

const toDigits = (value: number, minLength: number) => Array.from(String(value).padStart(minLength, "0"), Number);

/**
 * The largest unit that still counts leads (days, then hours, then minutes, at last the seconds
 * alone) and is written without a leading zero; the units under it always have two digits.
 */
export function countdownParts(countdown: Pick<Countdown, Unit>): { lead: CountdownPart; rest: CountdownPart[] } {
  const found = UNITS.findIndex((unit) => countdown[unit] > 0);
  const first = found === -1 ? UNITS.length - 1 : found;
  return {
    lead: { unit: UNITS[first], digits: toDigits(countdown[UNITS[first]], 1) },
    rest: UNITS.slice(first + 1).map((unit) => ({ unit, digits: toDigits(countdown[unit], 2) })),
  };
}
