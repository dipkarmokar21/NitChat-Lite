import http from 'node:http';
import crypto from 'node:crypto';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import dotenv from 'dotenv';
import { Server } from 'socket.io';
import { registerSocketHandlers } from './socket/socketHandler.js';

dotenv.config();

const PORT = Number(process.env.PORT) || 3001;
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || 'http://localhost:5173';
const TURN_URLS = (process.env.TURN_URLS || '')
  .split(',')
  .map((u) => u.trim())
  .filter(Boolean);
const TURN_SECRET = process.env.TURN_SECRET || '';
const TURN_TTL = Number(process.env.TURN_TTL) || 3600;

const DEFAULT_STUN_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

function buildIceConfig() {
  const iceServers = [...DEFAULT_STUN_SERVERS];
  let turnConfigured = false;

  if (TURN_URLS.length > 0 && TURN_SECRET) {
    // Generate short-lived HMAC-SHA1 TURN credentials (coturn REST API standard)
    const expiry = Math.floor(Date.now() / 1000) + TURN_TTL;
    const username = `${expiry}:${crypto.randomBytes(6).toString('hex')}`;
    const credential = crypto
      .createHmac('sha1', TURN_SECRET)
      .update(username)
      .digest('base64');

    iceServers.push({
      urls: TURN_URLS,
      username,
      credential,
    });
    turnConfigured = true;
  }

  return { iceServers, turnConfigured };
}

const app = express();

app.disable('x-powered-by');
app.use(helmet());
app.use(
  cors({
    origin: CLIENT_ORIGIN,
    methods: ['GET', 'POST'],
    credentials: false,
  })
);
app.use(express.json({ limit: '16kb' }));

app.get('/health', (_req, res) => {
  res.status(200).json({ status: 'ok', service: 'nitchat-lite-signaling' });
});

// Provides STUN + short-lived TURN config without hardcoding secrets in frontend
app.get('/api/ice-config', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json(buildIceConfig());
});

const httpServer = http.createServer(app);

const io = new Server(httpServer, {
  cors: {
    origin: CLIENT_ORIGIN,
    methods: ['GET', 'POST'],
  },
  // Faster disconnect detection for ephemeral sessions
  pingInterval: 8000,
  pingTimeout: 4000,
  transports: ['websocket', 'polling'],
});

registerSocketHandlers(io);

httpServer.listen(PORT, () => {
  console.log(`NitChat Lite signaling server listening on port ${PORT}`);
});