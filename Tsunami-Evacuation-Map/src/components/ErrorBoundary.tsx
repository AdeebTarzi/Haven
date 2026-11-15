/**
 * Error boundary: if the map or the panel throws while rendering, the rest of the page keeps
 * working and this area shows a calm fallback with the last route and a Reload button, instead of
 * React unmounting everything to a blank page. Two boundaries (map, panel) are used so a crash in
 * one never hides the other.
 *
 * A class component because React only offers error boundaries through class lifecycle methods.
 */
import { Component, type ReactNode } from "react";
import type { EvacuationPlan } from "../simulation/plan";
import { crashFallbackMessage } from "../simulation/routeExplanation";
import "./ErrorBoundary.css";

interface ErrorBoundaryProps {
  /** Which part of the screen this guards; sizes the fallback like the area it replaces. */
  area: "map" | "panel";
  /** The current plan, so the fallback can still say where to go. */
  plan: EvacuationPlan;
  children: ReactNode;
}

interface ErrorBoundaryState {
  crashed: boolean;
}

/** Catches render errors in its children and shows the last route with a way to recover. */
class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { crashed: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { crashed: true };
  }

  render(): ReactNode {
    if (!this.state.crashed) return this.props.children;
    return (
      <div className={`crash-fallback crash-${this.props.area}`} role="alert">
        <p className="crash-message">
          <span aria-hidden="true">⚠ </span>
          {crashFallbackMessage(this.props.plan)}
        </p>
        <button type="button" className="btn-primary" onClick={() => window.location.reload()}>
          <span aria-hidden="true">↺ </span>Reload
        </button>
      </div>
    );
  }
}

export default ErrorBoundary;
