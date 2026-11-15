/**
 * "Print or save directions": a small text button, quiet because it is a secondary action. A printed or PDF copy of the route is the most robust offline
 * fallback of all: it survives a dead battery. print.css strips the page to the route summary and
 * the numbered directions.
 */
import "./print.css";

interface PrintDirectionsProps {
  /** Hidden when there is no route to print. */
  hasRoute: boolean;
}

/** Opens the browser print dialog (which also offers "Save as PDF"). */
function PrintDirections({ hasRoute }: PrintDirectionsProps) {
  if (!hasRoute) return null;
  return (
    <button type="button" className="print-directions" onClick={() => window.print()}>
      Print or save directions
    </button>
  );
}

export default PrintDirections;
