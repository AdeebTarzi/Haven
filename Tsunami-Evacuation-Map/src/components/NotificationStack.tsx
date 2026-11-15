/**
 * Emergency notifications. A prominent stack directly above the route card (the newest batch,
 * max 3, until dismissed or replaced): next to the answer it changes and never on top of the map.
 * Also an assertive live region for screen readers and a "Recent alerts" list for the panel.
 * Severity is shown by icon AND colour, never colour alone.
 */
import type { NotificationSeverity } from "../simulation/changes";
import type { ShownNotification } from "../hooks/useNotifications";
import "./NotificationStack.css";

const SEVERITY_ICON: Record<NotificationSeverity, string> = { critical: "⚠", warning: "!", info: "i" };
const SEVERITY_LABEL: Record<NotificationSeverity, string> = { critical: "Critical", warning: "Warning", info: "Update" };

interface NotificationStackProps {
  visible: readonly ShownNotification[];
  latest: ShownNotification | null;
  onDismiss: (key: string) => void;
}

/** The stack of alert cards plus the assertive announcement of the newest one. */
export function NotificationStack({ visible, latest, onDismiss }: NotificationStackProps) {
  return (
    <>
      <p className="visually-hidden" aria-live="assertive" aria-atomic="true">
        {latest ? `${SEVERITY_LABEL[latest.severity]}: ${latest.title}. ${latest.message}` : ""}
      </p>
      {visible.length > 0 && (
        <ul className="notification-stack" aria-label="Alerts">
          {visible.map((n) => (
            <li key={n.key} className={`notification severity-${n.severity}`}>
              <span className="notification-icon" aria-hidden="true">{SEVERITY_ICON[n.severity]}</span>
              <div className="notification-body">
                <p className="notification-title">
                  <span className="visually-hidden">{SEVERITY_LABEL[n.severity]}: </span>
                  {n.title}
                </p>
                <p>{n.message}</p>
              </div>
              <button type="button" className="notification-dismiss" onClick={() => onDismiss(n.key)} aria-label={`Dismiss: ${n.title}`}>
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/** Collapsible history for the panel, newest first. The summary line names the latest alert. */
export function RecentAlerts({ history }: { history: readonly ShownNotification[] }) {
  if (history.length === 0) return null;
  return (
    <details className="card-section panel-fold">
      <summary>
        <strong>Recent alerts ({history.length}):</strong> {history[0]?.title}
      </summary>
      <ul className="recent-alerts">
        {history.map((n) => (
          <li key={n.key} className={`severity-${n.severity}`}>
            <span className="recent-icon" aria-hidden="true">{SEVERITY_ICON[n.severity]}</span>
            <span>
              <strong>{n.title}</strong> <span className="recent-time num">{new Date(n.receivedAt).toLocaleTimeString()}</span>
            </span>
          </li>
        ))}
      </ul>
    </details>
  );
}
