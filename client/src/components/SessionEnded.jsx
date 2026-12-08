export default function SessionEnded({ reason, onReturnHome }) {
  return (
    <section className="card">
      <header className="section-header">
        <h2 className="section-title">This conversation has ended.</h2>
        <p className="privacy-note">No chat history is available.</p>
      </header>

      {reason && <p className="ended-reason">{reason}</p>}

      <p className="memory-disclaimer">
        Session state has been cleared from this tab and the signaling server.
        Note: browser memory cleanup is best-effort and cannot erase screenshots
        or manually copied text.
      </p>

      <button
        type="button"
        className="btn btn-primary"
        onClick={onReturnHome}
      >
        Return to Home
      </button>
    </section>
  );
}