/**
 * One-click walking/driving toggle. A segmented pair of real buttons with aria-pressed, so it
 * works with the keyboard and announces its state.
 */
import type { TravelMode } from "../../simulation/plan";

const MODES: { mode: TravelMode; label: string }[] = [
  { mode: "walking", label: "Walking" },
  { mode: "driving", label: "Driving" },
];

interface ModeToggleProps {
  mode: TravelMode;
  onChange: (mode: TravelMode) => void;
}

/** Renders the two mode buttons; the selected one is filled and marked with a check. */
function ModeToggle({ mode, onChange }: ModeToggleProps) {
  return (
    <div className="mode-toggle" role="group" aria-label="Travel mode">
      {MODES.map((m) => (
        <button key={m.mode} type="button" aria-pressed={mode === m.mode} onClick={() => onChange(m.mode)}>
          {mode === m.mode && <span aria-hidden="true">✓ </span>}
          {m.label}
        </button>
      ))}
    </div>
  );
}

export default ModeToggle;
