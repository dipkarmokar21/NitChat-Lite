import { useEffect, useRef, useState } from 'react';
import { formatTime } from '../services/session.js';

export default function ChatRoom({
  connectionState,
  connectionError,
  messages,
  onSendMessage,
  onLeave,
}) {
  const [draft, setDraft] = useState('');
  const endRef = useRef(null);
  const textareaRef = useRef(null);

  const isConnected = connectionState === 'connected';

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const submitDraft = () => {
    if (!isConnected || !draft.trim()) return;
    const sent = onSendMessage(draft);
    if (sent) {
      setDraft('');
      if (textareaRef.current) {
        textareaRef.current.style.height = 'auto';
      }
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submitDraft();
    }
  };

  const handleInput = (e) => {
    setDraft(e.target.value);
    e.target.style.height = 'auto';
    e.target.style.height = `${Math.min(e.target.scrollHeight, 120)}px`;
  };

  const statusMeta = {
    connecting: { label: 'Establishing P2P DTLS tunnel...', dot: 'pulse' },
    connected: { label: 'Connected · Direct P2P (DTLS)', dot: 'connected' },
    reconnecting: { label: 'Connection unstable...', dot: '' },
    failed: { label: 'Connection failed', dot: 'error' },
    closed: { label: 'Channel closed', dot: 'error' },
  }[connectionState] || { label: 'Connecting...', dot: '' };

  return (
    <section className="chat-shell" aria-label="Temporary private chat">
      <header className="chat-header">
        <div className="chat-header-info">
          <div className="chat-title-row">
            <span className="chat-brand">NitChat Lite</span>
            <span className="ephemeral-badge">Temporary Session</span>
          </div>
          <div className="chat-status" role="status" aria-live="polite">
            <span className={`status-dot ${statusMeta.dot}`} />
            <span>{statusMeta.label}</span>
          </div>
        </div>

        <button
          type="button"
          className="btn btn-danger-outline"
          onClick={onLeave}
        >
          Leave Session
        </button>
      </header>

      <div className="ephemeral-notice">
        Messages travel directly between participants. Nothing is stored.
        Leaving ends this chat for both sides.
      </div>

      {connectionError && (
        <div className="chat-error-banner" role="alert">
          {connectionError}
        </div>
      )}

      <div className="messages-container">
        {messages.length === 0 ? (
          <div className="empty-chat">
            {isConnected
              ? 'Encrypted channel open. Say it. Leave nothing.'
              : 'Waiting for direct peer-to-peer connection...'}
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`message-row ${
                msg.sender === 'self' ? 'message-self' : 'message-peer'
              }`}
            >
              <div className="message-bubble">
                <p className="message-text">{msg.text}</p>
                <div className="message-meta">
                  <span>{formatTime(msg.timestamp)}</span>
                  {msg.sender === 'self' && (
                    <span>
                      · {msg.status === 'delivered' ? 'Delivered' : 'Sent'}
                    </span>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
        <div ref={endRef} />
      </div>

      <form
        className="composer"
        onSubmit={(e) => {
          e.preventDefault();
          submitDraft();
        }}
      >
        <textarea
          ref={textareaRef}
          className="composer-input"
          rows={1}
          placeholder={
            isConnected
              ? 'Type a message... (Enter to send, Shift+Enter for new line)'
              : 'Waiting for secure connection...'
          }
          value={draft}
          onChange={handleInput}
          onKeyDown={handleKeyDown}
          disabled={!isConnected}
          maxLength={4000}
        />
        <button
          type="submit"
          className="btn btn-primary composer-send"
          disabled={!isConnected || !draft.trim()}
        >
          Send
        </button>
      </form>
    </section>
  );
}