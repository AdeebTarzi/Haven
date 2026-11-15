/**
 * Scenario selector in the header. Lists every scenario the hook offers, with our invented demo
 * scenarios in their own clearly labelled group. Changing it reroutes instantly because the plan
 * is recomputed from state.
 */
import { isDemoScenario } from "../data/demoScenarios";
import type { Scenario } from "../simulation/types";

interface ScenarioControlsProps {
  options: readonly Scenario[];
  selectedId: string;
  onChange: (scenarioId: string) => void;
}

/** Options for one group of scenarios. */
function optionsFor(list: readonly Scenario[]) {
  return list.map((s) => (
    <option key={s.id} value={s.id}>
      {s.name}
    </option>
  ));
}

/** Labelled native select (keyboard and screen-reader friendly by default). */
function ScenarioControls({ options, selectedId, onChange }: ScenarioControlsProps) {
  const provided = options.filter((s) => !isDemoScenario(s.id));
  const demos = options.filter((s) => isDemoScenario(s.id));
  return (
    <div className="scenario-controls">
      <label htmlFor="scenario-select">Scenario</label>
      <select id="scenario-select" value={selectedId} onChange={(e) => onChange(e.target.value)}>
        <optgroup label="Provided scenarios">{optionsFor(provided)}</optgroup>
        {demos.length > 0 && <optgroup label="Our demo scenarios (illustrative)">{optionsFor(demos)}</optgroup>}
      </select>
    </div>
  );
}

export default ScenarioControls;
