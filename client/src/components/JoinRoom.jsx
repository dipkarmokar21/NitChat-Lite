import { useState } from 'react';
import { formatRoomCodeInput } from '../services/session.js';

export default function JoinRoom({
  initialCode = '',
  joining,
  error,
  onJoin,
  onBack,
}) {
  const [code, setCode] = useState(() => formatRoomCodeInput(initialCode));
  const [validationError, setValidationError] = useState('');

  const handleChange = (e) => {
    const formatted = formatRoomCodeInput(e.target.value);
    setCode(formatted);
    if (validationError) setValidationError('');
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const cleaned = code.replace(/[^A-Z0-9]/g, '');
    if (cleaned.length !== 16) {
      setValidationError('Enter a valid 16-character room code.');
      return;
    }
    onJoin(code);
  };

  const displayError = validationError || error;

  return (
    <section className="card">
      <header className="section-header">
        <h2 className="section-title">Join Private Room</h2>
        <p className="privacy-note">
          Enter the one-time invitation code shared with you.
        </p>
      </header>

      <form className="form-stack" onSubmit={handleSubmit} noValidate>
        <label className="field-label" htmlFor="room-code-input">
          Room Code
        </label>
        <input
          id="room-code-input"
          type="text"
          className="text-input code-input"
          placeholder="XXXX-XXXX-XXXX-XXXX"
          value={code}
          onChange={handleChange}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="characters"
          spellCheck={false}
          disabled={joining}
          autoFocus
        />

        {displayError && (
          <p className="error-text" role="alert">
            {displayError}
          </p>
        )}

        <div className="actions-stack">
          <button
            type="submit"
            className="btn btn-primary"
            disabled={joining || !code}
          >
            {joining ? 'Joining...' : 'Join Room'}
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={onBack}
            disabled={joining}
          >
            Back
          </button>
        </div>
      </form>
    </section>
  );
}