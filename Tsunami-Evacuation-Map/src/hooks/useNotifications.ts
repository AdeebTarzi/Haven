/**
 * Emergency notifications: diffs each new plan against the previous one (`diffPlans`). The newest
 * batch of alerts stays on the map until dismissed or replaced by a newer batch; earlier ones
 * remain in the "Recent alerts" history. Also reports which roads and points just changed,
 * so the map can pulse them once.
 *
 * StrictMode runs effects twice in development; the previous plan lives in a ref and a plan
 * object is diffed only once, so no alert is ever duplicated.
 */
import { useEffect, useRef, useState } from "react";
import { diffPlans, type PlanNotification } from "../simulation/changes";
import type { EvacuationPlan } from "../simulation/plan";
import type { NodeId } from "../simulation/types";

/** At most this many alerts are stacked on the map; older ones remain in "Recent alerts". */
const MAX_VISIBLE = 3;
/** Length of the "Recent alerts" history in the panel. */
const MAX_HISTORY = 8;

export interface ShownNotification extends PlanNotification {
  key: string; // unique per occurrence (the same road can close twice)
  receivedAt: number;
}

/** Roads and points that changed in the latest plan, with a generation so the pulse replays. */
export interface ChangeHighlight {
  generation: number;
  roads: string[];
  points: NodeId[];
}

export interface Notifications {
  visible: ShownNotification[];
  history: ShownNotification[];
  latest: ShownNotification | null;
  highlight: ChangeHighlight;
  dismiss: (key: string) => void;
}

/** Newly closed roads and newly unsafe points between two plans. */
function changesBetween(prev: EvacuationPlan, next: EvacuationPlan): { roads: string[]; points: NodeId[] } {
  const wasSafe = new Set(prev.safePoints.filter((p) => p.safe).map((p) => p.id));
  return {
    roads: next.closedRoads.filter((r) => !prev.closedRoads.includes(r)),
    points: next.safePoints.filter((p) => !p.safe && wasSafe.has(p.id)).map((p) => p.id),
  };
}

/**
 * Tracks alerts for the current plan. `resets` is the user's reset counter: when it changes, the
 * alert list is emptied and the reset itself is not diffed, so "Reset" never leaves or raises an
 * alert such as "Road F-H has reopened".
 */
export function useNotifications(plan: EvacuationPlan, resets: number): Notifications {
  const previous = useRef<EvacuationPlan | null>(null);
  const seenResets = useRef(resets);
  const [all, setAll] = useState<ShownNotification[]>([]);
  const [dismissed, setDismissed] = useState<ReadonlySet<string>>(new Set());
  const [highlight, setHighlight] = useState<ChangeHighlight>({ generation: 0, roads: [], points: [] });

  useEffect(() => {
    const prev = previous.current;
    if (prev === plan) return;
    previous.current = plan;
    if (seenResets.current !== resets) {
      seenResets.current = resets;
      setAll([]);
      return;
    }
    const fresh = diffPlans(prev, plan).map((n) => ({ ...n, key: `${n.id}@${plan.computedAt}`, receivedAt: plan.computedAt }));
    if (fresh.length > 0) {
      // A new occurrence of the same alert replaces the old one instead of stacking twice.
      const ids = new Set(fresh.map((n) => n.id));
      setAll((old) => [...fresh, ...old.filter((n) => !ids.has(n.id))].slice(0, MAX_HISTORY));
    }
    if (prev) {
      const changed = changesBetween(prev, plan);
      if (changed.roads.length + changed.points.length > 0) {
        setHighlight((h) => ({ generation: h.generation + 1, ...changed }));
      }
    }
  }, [plan, resets]);

  // Only the newest batch stays on the map: an older "route changed" alert would contradict the
  // current route. Earlier alerts remain in the history ("Recent alerts").
  const latestBatchAt = all[0]?.receivedAt;
  const visible = all.filter((n) => n.receivedAt === latestBatchAt && !dismissed.has(n.key)).slice(0, MAX_VISIBLE);
  return {
    visible,
    history: all,
    latest: all[0] ?? null,
    highlight,
    dismiss: (key) => setDismissed((d) => new Set(d).add(key)),
  };
}
