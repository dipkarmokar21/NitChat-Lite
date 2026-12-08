import { roomManager } from '../rooms/roomManager.js';

// Simple in-memory rate limiter for room creation & join attempts
const RATE_WINDOW_MS = 60 * 1000;
const MAX_CREATE_PER_MIN = 8;
const MAX_JOIN_PER_MIN = 15;

function createRateTracker() {
  const buckets = new Map();

  return function isAllowed(key, limit) {
    const now = Date.now();
    const timestamps = (buckets.get(key) || []).filter(
      (t) => now - t < RATE_WINDOW_MS
    );

    if (timestamps.length >= limit) {
      buckets.set(key, timestamps);
      return false;
    }

    timestamps.push(now);
    buckets.set(key, timestamps);
    return true;
  };
}

const checkCreateLimit = createRateTracker();
const checkJoinLimit = createRateTracker();

function terminateForSocket(io, socketId, reason) {
  const destroyed = roomManager.destroyRoomBySocket(socketId);
  if (!destroyed) return;

  const peerId =
    destroyed.creatorId === socketId ? destroyed.joinerId : destroyed.creatorId;

  if (peerId) {
    io.to(peerId).emit('session:terminated', { reason });
  }
}

export function registerSocketHandlers(io) {
  io.on('connection', (socket) => {
    const clientKey = socket.handshake.address || socket.id;

    socket.emit('signaling:ready', {
      connected: true,
      timestamp: Date.now(),
    });

    // 1. Create temporary room
    socket.on('room:create', (callback) => {
      if (typeof callback !== 'function') return;

      if (!checkCreateLimit(clientKey, MAX_CREATE_PER_MIN)) {
        callback({
          ok: false,
          error: 'Too many room requests. Please wait a minute.',
        });
        return;
      }

      const code = roomManager.createRoom(socket.id, (creatorId) => {
        io.to(creatorId).emit('session:terminated', {
          reason: 'Room invitation expired because no one joined.',
        });
      });

      callback({ ok: true, code });
    });

    // 2. Join temporary room
    socket.on('room:join', (payload, callback) => {
      if (typeof callback !== 'function') return;

      if (!checkJoinLimit(clientKey, MAX_JOIN_PER_MIN)) {
        callback({
          ok: false,
          error: 'Too many join attempts. Please wait a minute.',
        });
        return;
      }

      const codeInput = payload?.code;
      const result = roomManager.joinRoom(codeInput, socket.id);

      if (!result.ok) {
        callback({ ok: false, error: result.error });
        return;
      }

      callback({ ok: true, code: result.code });

      // Notify both participants to start WebRTC P2P handshake
      io.to(result.creatorId).emit('room:ready', { role: 'initiator' });
      io.to(result.joinerId).emit('room:ready', { role: 'responder' });
    });

    // 3. WebRTC Signaling ONLY (SDP Offer / Answer / ICE Candidates)
    // Actual chat messages NEVER pass through this server.
    socket.on('webrtc:offer', (payload) => {
      const peerId = roomManager.getPeerId(socket.id);
      if (!peerId || !payload?.sdp) return;
      io.to(peerId).emit('webrtc:offer', { sdp: payload.sdp });
    });

    socket.on('webrtc:answer', (payload) => {
      const peerId = roomManager.getPeerId(socket.id);
      if (!peerId || !payload?.sdp) return;
      io.to(peerId).emit('webrtc:answer', { sdp: payload.sdp });
    });

    socket.on('webrtc:ice-candidate', (payload) => {
      const peerId = roomManager.getPeerId(socket.id);
      if (!peerId || !payload?.candidate) return;
      io.to(peerId).emit('webrtc:ice-candidate', {
        candidate: payload.candidate,
      });
    });

    // 4. Explicit Leave / Cancel
    socket.on('session:leave', () => {
      terminateForSocket(io, socket.id, 'The other participant left the chat.');
    });

    // 5. Disconnect detection (tab close, refresh, network drop)
    socket.on('disconnect', () => {
      terminateForSocket(
        io,
        socket.id,
        'The other participant disconnected.'
      );
    });
  });
}