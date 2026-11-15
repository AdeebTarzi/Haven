/**
 * App shell: header, status banner, live updates, map and route panel. The map and the panel each
 * sit in their own error boundary, so a crash in one shows a fallback instead of a blank page. All state lives in
 * `useEvacuation` and `useNotifications`; components only render the plan they return.
 */
import "./fonts.css";
import "./App.css";
import CommandBox from "./components/CommandBox";
import ErrorBoundary from "./components/ErrorBoundary";
import EvacuationMap from "./components/EvacuationMap";
import Legend from "./components/Legend";
import LiveUpdatesBar from "./components/LiveUpdatesBar";
import MapData from "./components/MapData";
import { NotificationStack, RecentAlerts } from "./components/NotificationStack";
import OfflineNotice from "./components/OfflineNotice";
import Assumptions from "./components/panel/Assumptions";
import RoadCloser from "./components/panel/RoadCloser";
import ShelterCapacity from "./components/panel/ShelterCapacity";
import RouteAnnouncer from "./components/RouteAnnouncer";
import ScenarioControls from "./components/ScenarioControls";
import StartPicker from "./components/StartPicker";
import StatusBanner from "./components/StatusBanner";
import { SCENARIO_OPTIONS, useEvacuation } from "./hooks/useEvacuation";
import { useNotifications } from "./hooks/useNotifications";
// Last on purpose: its narrow-screen rules must override the component styles imported above.
import "./responsive.css";
import "./desktop-layout.css";
import "./short-screens.css";

/** Top-level layout. */
function App() {
  const evac = useEvacuation();
  const { plan, state } = evac;
  const alerts = useNotifications(plan, state.resets);

  return (
    <>
      <header id="top-header">
        <div className="title-block">
          <h1 id="header">HAVEN</h1>
          <p className="subtitle">Hazard-Aware Voice Evacuation Navigator · Victoria tsunami evacuation map</p>
        </div>
        <ScenarioControls options={SCENARIO_OPTIONS} selectedId={state.scenarioId} onChange={evac.setScenario} />
      </header>

      <StatusBanner scenario={evac.scenario} plan={plan} />
      <OfflineNotice />
      <LiveUpdatesBar
        feed={state.feed}
        clockMs={evac.clockMs}
        updatedAt={state.updatedAt}
        onPlay={evac.playFeed}
        onPause={evac.pauseFeed}
        onNext={evac.nextUpdate}
        onReset={evac.reset}
      />

      <main id="dashboard">
        <ErrorBoundary area="map" plan={plan}>
          <EvacuationMap
            plan={plan}
            start={state.start}
            routeKey={evac.routeKey}
            userClosedRoads={state.userClosedRoads}
            highlight={alerts.highlight}
            onSelectStart={evac.setStart}
            onToggleRoad={evac.toggleRoad}
          >
            <Legend />
          </EvacuationMap>
        </ErrorBoundary>
        <aside id="panel" aria-label="Evacuation route">
          <ErrorBoundary area="panel" plan={plan}>
            <CommandBox scenarioNames={SCENARIO_OPTIONS} onCommands={evac.runCommands} agentConnected={evac.agentConnected} />
            <StartPicker points={plan.safePoints} start={state.start} onSelectStart={evac.setStart} />
            <NotificationStack visible={alerts.visible} latest={alerts.latest} onDismiss={alerts.dismiss} />
            <MapData plan={plan} start={state.start} mode={state.mode} computeMs={evac.computeMs} onModeChange={evac.setMode} />
            <div className="panel-extras no-print">
              <RecentAlerts history={alerts.history} />
              <RoadCloser closedRoads={plan.closedRoads} userClosedRoads={state.userClosedRoads} onToggleRoad={evac.toggleRoad} />
              <ShelterCapacity points={plan.safePoints} onChange={evac.setOccupancyPercent} />
              <Assumptions />
            </div>
          </ErrorBoundary>
        </aside>
      </main>
      <RouteAnnouncer plan={plan} mode={state.mode} />
    </>
  );
}

export default App;
