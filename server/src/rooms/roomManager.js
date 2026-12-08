import crypto from 'node:crypto';

// Unambiguous uppercase alphanumeric alphabet (32 chars -> 5 bits per char)
const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const CODE_GROUPS = 4;
const GROUP_LENGTH = 4; // 16 chars = 80 bits of cryptographic entropy
const WAITING_ROOM_TTL_MS = 10 * 60 * 1000; // 10 minutes if nobody joins

class RoomManager {
  constructor() {
    // Strictly in-memory ephemeral state. No DB, no disk persistence.
    this.rooms = new Map(); // code -> { creatorId, joinerId, status, createdAt, expiryTimer }
    this.socketToRoom = new Map(); // socketId -> code
  }

  generateSecureCode() {
    let code = '';
    do {
      const bytes = crypto.randomBytes(CODE_GROUPS * GROUP_LENGTH);
      const chars = [];
      for (let i = 0; i < bytes.length; i++) {
        chars.push(ALPHABET[bytes[i] % ALPHABET.length]);
      }
      const raw = chars.join('');
      code = [
        raw.slice(0, 4),
        raw.slice(4, 8),
        raw.slice(8, 12),
        raw.slice(12, 16),
      ].join('-');
    } while (this.rooms.has(code));

    return code;
  }

  normalizeCode(input) {
    if (typeof input !== 'string') return '';
    const cleaned = input.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (cleaned.length !== 16) return '';
    return [
      cleaned.slice(0, 4),
      cleaned.slice(4, 8),
      cleaned.slice(8, 12),
      cleaned.slice(12, 16),
    ].join('-');
  }

  createRoom(socketId, onExpire) {
    // Ensure a socket can only belong to one room at a time
    if (this.socketToRoom.has(socketId)) {
      this.destroyRoomBySocket(socketId);
    }

    const code = this.generateSecureCode();
    const expiryTimer = setTimeout(() => {
      const room = this.rooms.get(code);
      if (room && room.status === 'waiting') {
        this.destroyRoom(code);
        if (typeof onExpire === 'function') {
          onExpire(room.creatorId);
        }
      }
    }, WAITING_ROOM_TTL_MS);

    this.rooms.set(code, {
      creatorId: socketId,
      joinerId: null,
      status: 'waiting', // 'waiting' | 'active'
      createdAt: Date.now(),
      expiryTimer,
    });
    this.socketToRoom.set(socketId, code);

    return code;
  }

  joinRoom(rawCode, socketId) {
    const code = this.normalizeCode(rawCode);
    if (!code) {
      return { ok: false, error: 'Invalid room code format.' };
    }

    const room = this.rooms.get(code);
    if (!room) {
      return {
        ok: false,
        error: 'Room not found, expired, or already ended.',
      };
    }

    if (room.creatorId === socketId) {
      return { ok: false, error: 'You cannot join your own room.' };
    }

    if (room.status !== 'waiting' || room.joinerId !== null) {
      return {
        ok: false,
        error: 'This room is already full or unavailable.',
      };
    }

    if (this.socketToRoom.has(socketId)) {
      this.destroyRoomBySocket(socketId);
    }

    clearTimeout(room.expiryTimer);
    room.expiryTimer = null;
    room.joinerId = socketId;
    room.status = 'active';
    this.socketToRoom.set(socketId, code);

    return {
      ok: true,
      code,
      creatorId: room.creatorId,
      joinerId: room.joinerId,
    };
  }

  getPeerId(socketId) {
    const code = this.socketToRoom.get(socketId);
    if (!code) return null;

    const room = this.rooms.get(code);
    if (!room || room.status !== 'active') return null;

    if (room.creatorId === socketId) return room.joinerId;
    if (room.joinerId === socketId) return room.creatorId;
    return null;
  }

  getRoomBySocket(socketId) {
    const code = this.socketToRoom.get(socketId);
    if (!code) return null;
    const room = this.rooms.get(code);
    return room ? { code, ...room } : null;
  }

  destroyRoom(code) {
    const room = this.rooms.get(code);
    if (!room) return null;

    if (room.expiryTimer) {
      clearTimeout(room.expiryTimer);
    }

    if (room.creatorId) this.socketToRoom.delete(room.creatorId);
    if (room.joinerId) this.socketToRoom.delete(room.joinerId);
    this.rooms.delete(code);

    return {
      code,
      creatorId: room.creatorId,
      joinerId: room.joinerId,
    };
  }

  destroyRoomBySocket(socketId) {
    const code = this.socketToRoom.get(socketId);
    if (!code) return null;
    return this.destroyRoom(code);
  }
}

export const roomManager = new RoomManager();