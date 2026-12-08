export default function Welcome({
  socketStatus,
  socketError,
  onCreateClick,
  onJoinClick,
}) {
  const isReady = socketStatus === 'connected';

  const statusText = {
    connecting: 'Connecting to signaling server...',
    connected: 'Ready for encrypted P2P session',
    disconnected: 'Signaling server disconnected',
    error: socketError || 'Signaling connection error',
  }[socketStatus];

  return (
    <section className="card">
      <header className="brand">
        <h1 className="brand-title">NitChat Lite</h1>
        <p className="brand-tagline">SAY IT. LEAVE NOTHING.</p>
      </header>

      <p className="privacy-note">
        Temporary one-to-one private text chat over encrypted peer-to-peer
        WebRTC. No accounts, no database, and no saved history. When either
        person leaves, the session ends for both.
      </p>

      <div className="actions-stack">
        <button
          type="button"
          className="btn btn-primary"
          onClick={onCreateClick}
          disabled={!isReady}
        >
          Create Room
        </button>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={onJoinClick}
          disabled={!isReady}
        >
          Join Room
        </button>
      </div>

      <div className="status-pill" role="status" aria-live="polite">
        <span
          className={`status-dot ${
            isReady
              ? 'connected'
              : socketStatus === 'error' || socketStatus === 'disconnected'
                ? 'error'
                : ''
          }`}
        />
        <span>{statusText}</span>
      </div>
    </section>
  );
}