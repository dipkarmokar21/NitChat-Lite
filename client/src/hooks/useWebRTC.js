import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchIceConfig } from '../services/session.js';

const MAX_MESSAGE_LENGTH = 4000;
const CONNECTION_TIMEOUT_MS = 20000;

export function useWebRTC({ socket, role, active, onPeerDisconnected }) {
  const [connectionState, setConnectionState] = useState('connecting');
  // 'connecting' | 'connected' | 'reconnecting' | 'failed' | 'closed'
  const [messages, setMessages] = useState([]);
  const [turnConfigured, setTurnConfigured] = useState(true);
  const [connectionError, setConnectionError] = useState('');

  const pcRef = useRef(null);
  const dcRef = useRef(null);
  const pendingCandidatesRef = useRef([]);
  const timeoutRef = useRef(null);
  const onPeerDisconnectedRef = useRef(onPeerDisconnected);

  useEffect(() => {
    onPeerDisconnectedRef.current = onPeerDisconnected;
  }, [onPeerDisconnected]);

  const cleanup = useCallback(() => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }

    if (dcRef.current) {
      dcRef.current.onopen = null;
      dcRef.current.onmessage = null;
      dcRef.current.onclose = null;
      dcRef.current.onerror = null;
      try {
        dcRef.current.close();
      } catch {
        // Ignore close errors
      }
      dcRef.current = null;
    }

    if (pcRef.current) {
      pcRef.current.onicecandidate = null;
      pcRef.current.ondatachannel = null;
      pcRef.current.onconnectionstatechange = null;
      pcRef.current.oniceconnectionstatechange = null;
      try {
        pcRef.current.close();
      } catch {
        // Ignore close errors
      }
      pcRef.current = null;
    }

    pendingCandidatesRef.current = [];
    setMessages([]);
    setConnectionError('');
  }, []);

  useEffect(() => {
    if (!active || !role || !socket) return;

    let cancelled = false;
    setConnectionState('connecting');
    setConnectionError('');
    setMessages([]);

    const attachDataChannel = (channel) => {
      dcRef.current = channel;

      channel.onopen = () => {
        if (cancelled) return;
        if (timeoutRef.current) {
          clearTimeout(timeoutRef.current);
          timeoutRef.current = null;
        }
        setConnectionState('connected');
        setConnectionError('');
      };

      channel.onmessage = (event) => {
        if (cancelled || typeof event.data !== 'string') return;
        try {
          const packet = JSON.parse(event.data);

          if (packet.type === 'msg' && typeof packet.text === 'string') {
            const incomingMsg = {
              id: packet.id || crypto.randomUUID(),
              sender: 'peer',
              text: packet.text.slice(0, MAX_MESSAGE_LENGTH),
              timestamp: Date.now(),
              status: 'received',
            };
            setMessages((prev) => [...prev, incomingMsg]);

            // Send delivery acknowledgment back over DataChannel
            if (channel.readyState === 'open') {
              channel.send(
                JSON.stringify({ type: 'ack', id: incomingMsg.id })
              );
            }
          } else if (packet.type === 'ack' && packet.id) {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === packet.id ? { ...m, status: 'delivered' } : m
              )
            );
          }
        } catch {
          // Ignore malformed packets
        }
      };

      channel.onclose = () => {
        if (cancelled) return;
        setConnectionState('closed');
      };

      channel.onerror = () => {
        if (cancelled) return;
        setConnectionError('Encrypted data channel encountered an error.');
      };
    };

    const flushPendingCandidates = async (pc) => {
      const queued = pendingCandidatesRef.current;
      pendingCandidatesRef.current = [];
      for (const candidate of queued) {
        try {
          await pc.addIceCandidate(new RTCIceCandidate(candidate));
        } catch {
          // Ignore stale candidates
        }
      }
    };

    const handleOffer = async ({ sdp }) => {
      const pc = pcRef.current;
      if (!pc || cancelled) return;
      try {
        await pc.setRemoteDescription(new RTCSessionDescription(sdp));
        await flushPendingCandidates(pc);
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit('webrtc:answer', { sdp: pc.localDescription });
      } catch {
        setConnectionState('failed');
        setConnectionError('Failed to complete WebRTC handshake.');
      }
    };

    const handleAnswer = async ({ sdp }) => {
      const pc = pcRef.current;
      if (!pc || cancelled) return;
      try {
        await pc.setRemoteDescription(new RTCSessionDescription(sdp));
        await flushPendingCandidates(pc);
      } catch {
        setConnectionState('failed');
        setConnectionError('Failed to process peer answer.');
      }
    };

    const handleIceCandidate = async ({ candidate }) => {
      const pc = pcRef.current;
      if (!pc || cancelled || !candidate) return;
      if (pc.remoteDescription && pc.remoteDescription.type) {
        try {
          await pc.addIceCandidate(new RTCIceCandidate(candidate));
        } catch {
          // Ignore invalid candidates
        }
      } else {
        pendingCandidatesRef.current.push(candidate);
      }
    };

    socket.on('webrtc:offer', handleOffer);
    socket.on('webrtc:answer', handleAnswer);
    socket.on('webrtc:ice-candidate', handleIceCandidate);

    (async () => {
      const { iceServers, turnConfigured: hasTurn } = await fetchIceConfig();
      if (cancelled) return;

      setTurnConfigured(hasTurn);

      const pc = new RTCPeerConnection({ iceServers });
      pcRef.current = pc;

      timeoutRef.current = setTimeout(() => {
        if (cancelled) return;
        if (dcRef.current?.readyState !== 'open') {
          setConnectionState('failed');
          setConnectionError(
            hasTurn
              ? 'Direct peer connection timed out. Please try a new room.'
              : 'Connection timed out. No TURN relay is configured, so strict NAT or corporate firewalls may block direct P2P connections.'
          );
        }
      }, CONNECTION_TIMEOUT_MS);

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          socket.emit('webrtc:ice-candidate', { candidate: event.candidate });
        }
      };

      pc.onconnectionstatechange = () => {
        if (cancelled) return;
        const state = pc.connectionState;
        if (state === 'connected') {
          if (dcRef.current?.readyState === 'open') {
            setConnectionState('connected');
          }
        } else if (state === 'disconnected') {
          setConnectionState('reconnecting');
        } else if (state === 'failed') {
          setConnectionState('failed');
          setConnectionError(
            hasTurn
              ? 'Peer-to-peer connection lost.'
              : 'Peer-to-peer connection failed. Without a TURN server, some networks cannot establish a direct connection.'
          );
        } else if (state === 'closed') {
          setConnectionState('closed');
        }
      };

      if (role === 'initiator') {
        const channel = pc.createDataChannel('nitchat-ephemeral', {
          ordered: true,
        });
        attachDataChannel(channel);

        try {
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          socket.emit('webrtc:offer', { sdp: pc.localDescription });
        } catch {
          setConnectionState('failed');
          setConnectionError('Unable to initialize encrypted connection.');
        }
      } else {
        pc.ondatachannel = (event) => {
          attachDataChannel(event.channel);
        };
      }
    })();

    return () => {
      cancelled = true;
      socket.off('webrtc:offer', handleOffer);
      socket.off('webrtc:answer', handleAnswer);
      socket.off('webrtc:ice-candidate', handleIceCandidate);
      cleanup();
    };
  }, [active, role, socket, cleanup]);

  const sendMessage = useCallback((rawText) => {
    const text = rawText.trim();
    if (!text) return false;

    const channel = dcRef.current;
    if (!channel || channel.readyState !== 'open') return false;

    const id = crypto.randomUUID();
    const timestamp = Date.now();
    const safeText = text.slice(0, MAX_MESSAGE_LENGTH);

    try {
      channel.send(
        JSON.stringify({
          type: 'msg',
          id,
          text: safeText,
          sentAt: timestamp,
        })
      );

      setMessages((prev) => [
        ...prev,
        {
          id,
          sender: 'self',
          text: safeText,
          timestamp,
          status: 'sent',
        },
      ]);
      return true;
    } catch {
      return false;
    }
  }, []);

  return {
    connectionState,
    messages,
    sendMessage,
    cleanup,
    turnConfigured,
    connectionError,
  };
}