/**
 * Shared SVG definitions: the hazard hatch pattern and the filter that dims the base map.
 * The hatch means hazard zones never rely on colour alone.
 */

export const HAZARD_HATCH_ID = "hazard-hatch";
export const DIM_FILTER_ID = "dim-base-map";

/** Renders the <defs> block used by every map layer. */
function MapDefs() {
  return (
    <defs>
      <pattern id={HAZARD_HATCH_ID} width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <rect width="12" height="12" className="hatch-bg" />
        <line x1="0" y1="0" x2="0" y2="12" className="hatch-line" />
      </pattern>
      <filter id={DIM_FILTER_ID}>
        {/* Desaturate the base map so the coloured overlays carry the meaning. */}
        <feColorMatrix type="saturate" values="0.15" />
      </filter>
    </defs>
  );
}

export default MapDefs;
