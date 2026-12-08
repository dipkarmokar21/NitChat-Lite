import { useCallback, useEffect, useRef, useState } from 'react';
import { useSocket } from './hooks/useSocket.js';
import { useWebRTC } from './hooks/useWebRTC.js';
import { extractInviteCodeFromUrl } from './services/session.js';
import Welcome from './components/Welcome.jsx';
import CreateRoom from './components/CreateRoom.jsx';
import JoinRoom from './components/JoinRoom.jsx';
import ChatRoom from './components/ChatRoom.jsx';
import SessionEnded from './components/SessionEnded.jsx';

export default function App() {
  const { socket, status: socketStatus, error: socketError } = useSocket();

  const [screen, setScreen] = useState('welcome');
  // 'welcome' | 'create' | 'join' | 'chat' | 'ended'
  const [roomCode, setRoomCode] = useState('');
  const [prefillCode, setPrefillCode] = useState('');
  const [role, setRole] = useState(null); // 'initiator' | 'responder'
  const [loading, setLoading] = useState(false);
  const [actionError, setActionError] = useState('');
  const [endReason, setEndReason] = useState('');

  const screenRef = useRef(screen);
  useEffect(() => {
    screenRef.current = screen;
  }, [screen]);

  const {
    connectionState,
    messages,
    sendMessage,
    cleanup: cleanupWebRTC,
    connectionError,
  } = useWebRTC({
    socket,
    role,
    active: screen === 'chat',
  });

  const endSessionLocally = useCallback(
    (reason) => {
      cleanupWebRTC();
      setRoomCode('');
      setPrefillCode('');
      setRole(null);
      setLoading(false);
      setActionError('');
      setEndReason(reason || '');
      setScreen('ended');
    },
    [cleanupWebRTC]
  );

  // Detect ?room=CODE invite links on initial load
  useEffect(() => {
    const invitedCode = extractInviteCodeFromUrl();
    if (invitedCode) {
      setPrefillCode(invitedCode);
      setScreen('join');
    }
  }, []);

  // Listen to server room lifecycle events
  useEffect(() => {
    const handleRoomReady = ({ role: assignedRole }) => {
      setRole(assignedRole);
      setLoading(false);
      setActionError('');
      setScreen('chat');
    };

    const handleSessionTerminated = ({ reason }) => {
      if (screenRef.current === 'chat' || screenRef.current === 'create') {
        endSessionLocally(reason || 'The session was terminated.');
      }
    };

    // If signaling drops during an active session, terminate cleanly
    const handleSocketDisconnect = () => {
      if (screenRef.current === 'chat' || screenRef.current === 'create') {
        endSessionLocally('Disconnected from signaling server.');
      }
    };

    socket.on('room:ready', handleRoomReady);
    socket.on('session:terminated', handleSessionTerminated);
    socket.on('disconnect', handleSocketDisconnect);

    return () => {
      socket.off('room:ready', handleRoomReady);
      socket.off('session:terminated', handleSessionTerminated);
      socket.off('disconnect', handleSocketDisconnect);
    };
  }, [socket, endSessionLocally]);

  // Best-effort leave signal on tab close / refresh (server disconnect is fallback)
  useEffect(() => {
    const handleUnload = () => {
      if (screenRef.current === 'chat' || screenRef.current === 'create') {
        socket.emit('session:leave');
      }
    };

    window.addEventListener('pagehide', handleUnload);
    window.addEventListener('beforeunload', handleUnload);
    return () => {
      window.removeEventListener('pagehide', handleUnload);
      window.removeEventListener('beforeunload', handleUnload);
    };
  }, [socket]);

  const handleGenerateRoom = () => {
    setLoading(true);
    setActionError('');
    socket.emit('room:create', (res) => {
      setLoading(false);
      if (res?.ok && res.code) {
        setRoomCode(res.code);
      } else {
        setActionError(res?.error || 'Could not create room.');
      }
    });
  };

  const handleCancelCreate = () => {
    if (roomCode) {
      socket.emit('session:leave');
    }
    setRoomCode('');
    setActionError('');
    setScreen('welcome');
  };

  const handleJoinRoom = (code) => {
    setLoading(true);
    setActionError('');
    socket.emit('room:join', { code }, (res) => {
      if (!res?.ok) {
        setLoading(false);
        setActionError(res?.error || 'Could not join room.');
      } else {
        setRoomCode(res.code);
      }
    });
  };

  const handleLeaveSession = () => {
    socket.emit('session:leave');
    endSessionLocally('You left the conversation.');
  };

  const handleReturnHome = () => {
    setEndReason('');
    setActionError('');
    setScreen('welcome');
  };

  return (
    <main className={`app-shell ${screen === 'chat' ? 'app-shell-chat' : ''}`}>
      {screen === 'welcome' && (
        <Welcome
          socketStatus={socketStatus}
          socketError={socketError}
          onCreateClick={() => {
            setActionError('');
            setScreen('create');
          }}
          onJoinClick={() => {
            setActionError('');
            setScreen('join');
          }}
        />
      )}

      {screen === 'create' && (
        <CreateRoom
          roomCode={roomCode}
          creating={loading}
          error={actionError}
          onGenerate={handleGenerateRoom}
          onCancel={handleCancelCreate}
        />
      )}

      {screen === 'join' && (
        <JoinRoom
          initialCode={prefillCode}
          joining={loading}
          error={actionError}
          onJoin={handleJoinRoom}
          onBack={() => {
            setPrefillCode('');
            setActionError('');
            setScreen('welcome');
          }}
        />
      )}

      {screen === 'chat' && (
        <ChatRoom
          connectionState={connectionState}
          connectionError={connectionError}
          messages={messages}
          onSendMessage={sendMessage}
          onLeave={handleLeaveSession}
        />
      )}

      {screen === 'ended' && (
        <SessionEnded reason={endReason} onReturnHome={handleReturnHome} />
      )}
    </main>
  );
}