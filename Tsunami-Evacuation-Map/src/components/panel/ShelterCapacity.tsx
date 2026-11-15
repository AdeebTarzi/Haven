/**
 * Shelter capacity: our sample occupancy per safe point, as a bar plus "% full" text, with a
 * slider so the demo can show congestion changing the recommendation. Collapsed by default, with
 * the fullest points named in the summary line, so the panel stays short until it is needed. The percentage and the
 * people count both come from simulation/congestion; this component only draws them.
 */
import { occupancyPercent } from "../../simulation/congestion";
import type { SafePointStatus } from "../../simulation/plan";
import type { NodeId } from "../../simulation/types";

/** Slider granularity in percent. */
const SLIDER_STEP = 5;
const SLIDER_MAX = 100;
/** How many points the collapsed summary names (the fullest ones, which matter most). */
const SUMMARY_POINTS = 2;

interface ShelterCapacityProps {
  points: readonly SafePointStatus[];
  onChange: (id: NodeId, percent: number) => void;
}

/** One row: name, bar, "% full" + level as text, and the slider. */
function ShelterRow({ point, onChange }: { point: SafePointStatus; onChange: ShelterCapacityProps["onChange"] }) {
  const percent = occupancyPercent(point.occupancy, point.capacity);
  const sliderId = `occupancy-${point.id}`;
  return (
    <li className="shelter-row">
      <label htmlFor={sliderId} className="shelter-name">
        Point {point.id}
      </label>
      <div className="shelter-bar" aria-hidden="true">
        <div className={`shelter-fill level-${point.congestion}`} style={{ width: `${Math.min(percent, SLIDER_MAX)}%` }} />
      </div>
      <span className="shelter-text num">
        {percent}% full ({point.congestion})
      </span>
      <input
        id={sliderId}
        type="range"
        min={0}
        max={SLIDER_MAX}
        step={SLIDER_STEP}
        value={Math.min(percent, SLIDER_MAX)}
        aria-valuetext={`${percent}% full, ${point.occupancy} of ${point.capacity} people`}
        onChange={(e) => onChange(point.id, Number(e.target.value))}
      />
    </li>
  );
}

/** "H 60% full, K 55% full…": the fullest safe points, for the collapsed summary line. */
function fullestSummary(safe: readonly SafePointStatus[]): string {
  const percentOf = (point: SafePointStatus) => occupancyPercent(point.occupancy, point.capacity);
  const fullest = [...safe].sort((a, b) => percentOf(b) - percentOf(a) || a.id.localeCompare(b.id)).slice(0, SUMMARY_POINTS);
  const text = fullest.map((point) => `${point.id} ${percentOf(point)}% full`).join(", ");
  return safe.length > SUMMARY_POINTS ? `${text}…` : text;
}

/** The collapsible capacity section. */
function ShelterCapacity({ points, onChange }: ShelterCapacityProps) {
  const safe = points.filter((p) => p.safe);
  return (
    <details className="card-section panel-fold shelter no-print">
      <summary>
        <strong>Shelter capacity:</strong> <span className="num">{fullestSummary(safe)}</span>
      </summary>
      <p className="shelter-hint">Drag a slider to simulate crowding. The recommendation updates instantly.</p>
      <ul className="shelter-list">
        {safe.map((p) => (
          <ShelterRow key={p.id} point={p} onChange={onChange} />
        ))}
      </ul>
    </details>
  );
}

export default ShelterCapacity;
