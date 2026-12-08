import { useState } from 'react';
import { buildInviteLink } from '../services/session.js';

export default function CreateRoom({
  roomCode,
  creating,
  error,
  onGenerate,
  onCancel,
}) {
  const [copiedType, setCopiedType] = useState('');

  const handleCopy = async (text, type) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(type);
      setTimeout(() => setCopiedType(''), 2000);
    } catch {
      setCopiedType('');
    }
  };

  return (
    <section className="card">
      <header className="section-header">
        <h2 className="section-title">Create Private Room</h2>
        <p className="privacy-note">
          Generate a one-time invitation code. Only one other person can join,
          and the code cannot be reused.
        </p>
      </header>

      {!roomCode ? (
        <div className="actions-stack">
          <button
            type="button"
            className="btn btn-primary"
            onClick={onGenerate}
            disabled={creating}
          >
            {creating ? 'Generating...' : 'Generate Room Code'}
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={onCancel}
            disabled={creating}
          >
            Back
          </button>
        </div>
      ) : (
        <>
          <div className="code-box">
            <span className="code-label">One-time invitation code</span>
            <code className="code-value">{roomCode}</code>
          </div>

          <div className="actions-row">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => handleCopy(roomCode, 'code')}
            >
              {copiedType === 'code' ? 'Code Copied' : 'Copy Code'}
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => handleCopy(buildInviteLink(roomCode), 'link')}
            >
              {copiedType === 'link' ? 'Link Copied' : 'Copy Link'}
            </button>
          </div>

          <div className="status-pill" role="status" aria-live="polite">
            <span className="status-dot pulse" />
            <span>Waiting for participant to join...</span>
          </div>

          <button type="button" className="btn btn-ghost" onClick={onCancel}>
            Cancel Room
          </button>
        </>
      )}

      {error && (
        <p className="error-text" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}