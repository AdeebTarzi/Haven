/**
 * Map legend. Each swatch is drawn with the same SVG shapes and CSS classes as the map itself,
 * at the same scale, so symbol and meaning can never drift apart. Every entry pairs a shape
 * with text, never colour alone. Labels are short enough for one line each, so the legend is a
 * slim column at the top of the map card and needs no box or visible heading of its own.
 */
import type { ReactNode } from "react";
import { HAZARD_HATCH_ID } from "./map/MapDefs";
import "./Legend.css";

/** Swatches use map units: a 64-unit box shows symbols at the same size as on the map. */
const SWATCH_VIEWBOX = "-32 -32 64 64";

interface LegendEntry {
  label: string;
  symbol: ReactNode;
}

const ENTRIES: LegendEntry[] = [
  {
    label: "Your route",
    symbol: (
      <>
        <line x1="-30" y1="0" x2="30" y2="0" className="route-casing" />
        <line x1="-30" y1="0" x2="30" y2="0" className="route-line" />
        <path d="M-3 -5L2 0L-3 5" className="chevron" />
      </>
    ),
  },
  {
    label: "Backup (alternative)",
    symbol: (
      <>
        <line x1="-30" y1="0" x2="30" y2="0" className="route-alt-casing" />
        <line x1="-30" y1="0" x2="30" y2="0" className="route-alt" />
      </>
    ),
  },
  { label: "Nearest, if crowded", symbol: <line x1="-30" y1="0" x2="30" y2="0" className="route-nearest-line" /> },
  {
    label: "Closed road",
    symbol: (
      <>
        <line x1="-30" y1="0" x2="30" y2="0" className="road road-closed" />
        <circle r="13" className="closure-badge" />
        <path d="M-7 -7L7 7M7 -7L-7 7" className="closure-x" />
      </>
    ),
  },
  { label: "Hazard zone", symbol: <circle r="26" className="hazard-zone" fill={`url(#${HAZARD_HATCH_ID})`} /> },
  {
    label: "Safe point, 20 m+",
    symbol: (
      <>
        <circle r="20" className="safe-ring" />
        <circle r="15" className="marker-safe" />
        <path d="M-7 0L-2 5L7 -5" className="marker-glyph" />
      </>
    ),
  },
  {
    // Low ground is not flooded: it is only too low to be a destination. The label says so.
    label: "Low ground, not safe",
    symbol: (
      <>
        <path d="M0 -19L18 13H-18Z" className="marker-low" />
        <text y="9" className="marker-mark" textAnchor="middle">!</text>
      </>
    ),
  },
  {
    label: "Flooded point",
    symbol: (
      <>
        <circle r="15" className="marker-flooded" />
        <text y="7" className="marker-mark" textAnchor="middle">!</text>
      </>
    ),
  },
  {
    label: "You are here",
    symbol: (
      <g transform="translate(0 20)">
        <path d="M0 0C-5 -12 -15 -20 -15 -34A15 15 0 1 1 15 -34C15 -20 5 -12 0 0Z" transform="scale(0.85)" className="pin-body" />
      </g>
    ),
  },
  { label: "Crossing", symbol: <circle r="5" className="junction" /> },
];

/** Renders the legend list. The hatch pattern is referenced from the map's <defs>. */
function Legend() {
  return (
    <section className="legend" aria-labelledby="legend-title">
      <h2 id="legend-title" className="visually-hidden">Map legend</h2>
      <ul>
        {ENTRIES.map((entry) => (
          <li key={entry.label}>
            <svg viewBox={SWATCH_VIEWBOX} width="26" height="26" aria-hidden="true">
              {entry.symbol}
            </svg>
            <span>{entry.label}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default Legend;
