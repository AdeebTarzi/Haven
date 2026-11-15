/**
 * Turns an `EvacuationPlan` into two or three short sentences for VoiceOS to read aloud: the
 * destination with distance and time, the first two directions, then the backup and any warning.
 *
 * Every word comes from the same plan the screen renders, so what is heard matches what is shown.
 * Wording is written for the ear: "6 hours 40 minutes" instead of "6 h 40 min", and no brackets.
 * Pure string building.
 */
import { MINUTES_PER_HOUR } from "../simulation/constants";
import { formatDistance } from "../simulation/directions";
import { placeName } from "../simulation/placeNames";
import { NO_ROUTE_MESSAGE, type EvacuationPlan, type Route, type RouteStep } from "../simulation/plan";

/** How many directions are read out. More than two is hard to remember by ear; the screen has the rest. */
const SPOKEN_STEPS = 2;

/** Asked when no start is set, so the agent knows what to ask the user next. */
export const NO_START_PROMPT = "No starting point is set yet. Which point are you at, A to P?";

/** "1 hour", "40 minutes", "6 hours 40 minutes". Rounds to whole minutes first, like `formatDuration`. */
export function spokenDuration(hours: number): string {
  const totalMinutes = Math.round(Math.max(0, hours) * MINUTES_PER_HOUR);
  const wholeHours = Math.floor(totalMinutes / MINUTES_PER_HOUR);
  const minutes = totalMinutes % MINUTES_PER_HOUR;
  const parts = [
    wholeHours > 0 ? `${wholeHours} ${wholeHours === 1 ? "hour" : "hours"}` : "",
    minutes > 0 || wholeHours === 0 ? `${minutes} ${minutes === 1 ? "minute" : "minutes"}` : "",
  ];
  return parts.filter(Boolean).join(" ");
}

/** Where one step leads, by ear: a lettered point, or a crossing named by the points it lies between. */
function spokenHeading(step: RouteStep): string {
  return `to ${placeName(step.to)}`;
}

/** The first two directions as one sentence, e.g. "First take the road to the crossing between G and H, then continue to H." */
function spokenDirections(route: Route): string {
  const [first, second] = route.steps.slice(0, SPOKEN_STEPS);
  if (!first) return "";
  const more = route.steps.length > SPOKEN_STEPS ? " The rest is on the screen." : "";
  return `First take the road ${spokenHeading(first)}${second ? `, then continue ${spokenHeading(second)}` : ""}.${more}`;
}

/** The backup sentence, or "" when the plan has no alternative. */
function spokenBackup(plan: EvacuationPlan): string {
  const backup = plan.alternative;
  if (!backup) return "";
  const sameDestination = backup.destination === plan.recommended?.destination;
  return `Backup: ${backup.destination}${sameDestination ? " by another road" : ""}, ${formatDistance(backup.distance)}.`;
}

/**
 * What is worth saying after the route: the tie-break when another safe point was just as near
 * ("why C and not A?" is the first thing people ask), then the most urgent warning or, when
 * congestion moved the recommendation away from the nearest safe point, the reason for that.
 */
function spokenCaution(plan: EvacuationPlan): string {
  const [warning] = plan.warnings;
  const caution = warning ? `Warning: ${warning}` : plan.recommended !== plan.nearest ? plan.recommendationReason : "";
  const tieBreak = plan.tieBreak && !caution.includes(plan.tieBreak) ? plan.tieBreak : "";
  return [tieBreak, caution].filter(Boolean).join(" ");
}

/**
 * The spoken summary of a plan. Covers all four plan states, so the agent always has something
 * true to say: no start, already safe, a route, or no route at all.
 */
export function speakPlan(plan: EvacuationPlan): string {
  const route = plan.recommended;
  const sentences: string[] = [];
  if (plan.status === "no-start") sentences.push(NO_START_PROMPT);
  else if (plan.status === "no-route" || !route) sentences.push(NO_ROUTE_MESSAGE);
  else if (plan.status === "already-safe") {
    const other = plan.alternative;
    sentences.push(`You are at ${plan.start}, a safe point. Stay here.`);
    if (other) sentences.push(`The nearest other safe point is ${other.destination}, ${formatDistance(other.distance)} away.`);
  } else {
    sentences.push(
      `From ${plan.start}, go to ${route.destination}: ${formatDistance(route.distance)}, about ${spokenDuration(route.travelTimeHours)} ${plan.mode}.`,
      spokenDirections(route),
      spokenBackup(plan),
    );
  }
  if (plan.status !== "no-start") sentences.push(spokenCaution(plan));
  return sentences.filter(Boolean).join(" ");
}
