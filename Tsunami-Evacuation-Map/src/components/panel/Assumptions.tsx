/**
 * "Our assumptions": the sample-data assumptions behind congestion, stated in the UI as the
 * handout requires. Collapsed by default so it does not lengthen the panel; one click opens it.
 */
import { ASSUMPTIONS } from "../../data/congestion";

/** The collapsible assumptions list. */
function Assumptions() {
  return (
    <details className="card-section panel-fold no-print">
      <summary>
        <strong>Our assumptions:</strong> congestion numbers are our own sample data
      </summary>
      <ul className="assumptions">
        {ASSUMPTIONS.map((assumption) => (
          <li key={assumption}>{assumption}</li>
        ))}
      </ul>
    </details>
  );
}

export default Assumptions;
