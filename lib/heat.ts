import type { EventStatus } from "@/modules/events/events.interface";

/**
 * How close a deadline is, told as the temperature of metal: cold while it is far away, warm in the
 * last week, hot on the day itself. The names match the --heat tokens in app/globals.css
 * ([data-heat="..."]), so a colour on screen always means the same distance in time.
 */
export type Heat = "cold" | "warm" | "hot" | "spent";

const HEAT_BY_STATUS: Record<EventStatus, Heat> = {
  later: "cold",
  soon: "warm",
  today: "hot",
  past: "spent",
};

export function heatOf(status: EventStatus): Heat {
  return HEAT_BY_STATUS[status];
}

const HOUR = 3600;
const DAY = 24 * HOUR;

/**
 * Continuous version for the renderer, 0 (cold metal) to 1 (glowing). Nothing until a week before,
 * then a first glow that rises slowly to the last day, and the steep part down to the last hour.
 */
export function temperature(secondsLeft: number): number {
  if (secondsLeft <= HOUR) return 1;
  if (secondsLeft >= 7 * DAY) return 0;
  if (secondsLeft >= DAY) return 0.2 + 0.2 * (1 - (secondsLeft - DAY) / (6 * DAY));
  return 0.4 + 0.6 * (1 - Math.log(secondsLeft / HOUR) / Math.log(DAY / HOUR));
}
