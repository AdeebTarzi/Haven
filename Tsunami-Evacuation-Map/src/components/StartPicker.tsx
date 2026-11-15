/**
 * Keyboard-friendly alternative to clicking the map: a native select listing points A–P.
 * Junctions are never offered because the plan's safety table only contains A–P. The call to
 * action is bold only until a location is chosen; after that the row is a quiet label.
 */
import type { SafePointStatus } from "../simulation/plan";
import type { NodeId } from "../simulation/types";

interface StartPickerProps {
  points: readonly SafePointStatus[];
  start: NodeId | null;
  onSelectStart: (id: NodeId | null) => void;
}

const NONE = "";

/** Native select mirroring the map selection, so both inputs always agree. */
function StartPicker({ points, start, onSelectStart }: StartPickerProps) {
  return (
    <div className="start-picker">
      <p className="hint">
        {start ? "Your location" : <><strong>Click your location on the map</strong> or choose it here:</>}
      </p>
      <label htmlFor="start-select" className="visually-hidden">Your location</label>
      <select
        id="start-select"
        value={start ?? NONE}
        onChange={(e) => {
          const match = points.find((p) => p.id === e.target.value);
          onSelectStart(match ? match.id : null);
        }}
      >
        <option value={NONE}>Choose your location</option>
        {points.map((p) => (
          <option key={p.id} value={p.id}>
            Point {p.id} ({p.elevation} m)
          </option>
        ))}
      </select>
    </div>
  );
}

export default StartPicker;
