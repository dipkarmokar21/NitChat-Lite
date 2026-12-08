const SIGNALING_URL =
  import.meta.env.VITE_SIGNALING_URL || 'http://localhost:3001';

const FALLBACK_ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

export async function fetchIceConfig() {
  try {
    const res = await fetch(`${SIGNALING_URL}/api/ice-config`, {
      cache: 'no-store',
    });
    if (!res.ok) throw new Error('ICE config request failed');
    const data = await res.json();
    return {
      iceServers:
        Array.isArray(data.iceServers) && data.iceServers.length > 0
          ? data.iceServers
          : FALLBACK_ICE_SERVERS,
      turnConfigured: Boolean(data.turnConfigured),
    };
  } catch {
    return {
      iceServers: FALLBACK_ICE_SERVERS,
      turnConfigured: false,
    };
  }
}

export function buildInviteLink(code) {
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('room', code);
  return url.toString();
}

export function extractInviteCodeFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const code = params.get('room');
  if (!code) return '';

  // Remove the one-time invite code from the address bar immediately
  const cleanUrl = `${window.location.origin}${window.location.pathname}`;
  window.history.replaceState({}, document.title, cleanUrl);
  return code.trim();
}

export function formatRoomCodeInput(raw) {
  const cleaned = raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16);
  const parts = [];
  for (let i = 0; i < cleaned.length; i += 4) {
    parts.push(cleaned.slice(i, i + 4));
  }
  return parts.join('-');
}

export function formatTime(timestamp) {
  return new Date(timestamp).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}