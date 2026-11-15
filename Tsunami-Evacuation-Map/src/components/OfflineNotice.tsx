/**
 * Banner shown only while offline. It tells the user the map is still trustworthy for routing
 * (computed locally) but road and hazard information is the last known state.
 */
import { useOnlineStatus } from "../hooks/useOnlineStatus";
import "./OfflineNotice.css";

/** Renders nothing while online; an icon + text banner (not colour alone) while offline. */
function OfflineNotice() {
  const online = useOnlineStatus();
  if (online) return null;
  return (
    <div id="offline-notice" role="status" aria-live="polite">
      <span className="offline-icon" aria-hidden="true">
        ⚡
      </span>
      <p>
        <strong>Offline.</strong> Your location, travel mode and scenario are kept, and routing still works on this
        device. Live road and hazard updates resume when you reconnect.
      </p>
    </div>
  );
}

export default OfflineNotice;
