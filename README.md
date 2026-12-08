# NitChat Lite

**SAY IT. LEAVE NOTHING.**

Temporary, private, one-to-one text messenger using React, Vite, Express, Socket.IO, and WebRTC DataChannels.

---

## How to Run (2 Separate Terminals)

### Terminal 1 — Backend (Server)
```bash
cd nitchat-lite/server
npm install
npm run dev
```
Runs on: `http://localhost:3001`

### Terminal 2 — Frontend (Client)
```bash
cd nitchat-lite/client
npm install
npm run dev
```
Runs on: `http://localhost:5173`

---

## Frontend & Backend Connection

Keep both `.env` files pointed to each other:

**`server/.env`**
```env
PORT=3001
CLIENT_ORIGIN=http://localhost:5173
NODE_ENV=development
```

**`client/.env`**
```env
VITE_SIGNALING_URL=http://localhost:3001
```

---

## Same Wi-Fi / Local Network Setup
1. Run `ipconfig` in PowerShell and copy your PC's **IPv4 Address** (e.g., `192.168.0.105`).
2. Set `host: true` inside `server` in `client/vite.config.js`.
3. Replace `localhost` with your IPv4 address in both `server/.env` and `client/.env`.
4. Restart both terminals and open `http://<YOUR_IPV4>:5173` on both devices.

---

## Quick Test
1. Keep both terminals running.
2. Open `http://localhost:5173` in two browser windows (or one normal + one incognito).
3. Click **Create Room** in one window and **Join Room** with the code in the other.