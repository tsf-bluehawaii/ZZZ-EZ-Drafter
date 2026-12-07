import { useEffect, useRef, useState } from 'react';
import { AppShell, type ShellTab } from './components/AppShell.tsx';
import { DraftRoom } from './components/DraftRoom.tsx';
import {
  LobbyView,
  type HostLaunchParams,
  type JoinLaunchParams,
  type LocalLaunchParams,
} from './components/LobbyView.tsx';
import { RulesView } from './components/RulesView.tsx';
import {
  getAllAgents,
  getExtraAgentsBeyondBundled,
  initAgentRoster,
  subscribeAgents,
} from './data/agents.ts';
import type { ClientIntent, DraftState, PeerRole } from './engine/types.ts';
import {
  createClientDraftController,
  createHostDraftController,
  createLocalDraftController,
  generateRoomCode,
  sanitizeRoomCode,
  type ConnectionStatus,
  type DraftController,
} from './p2p/peerManager.ts';

const PUBLIC_WEB_URL_KEY = 'zzz-drafter-public-web-url';

function getInitialUrlParams(): { roomCode: string; role: PeerRole; autoSpectate: boolean } {
  const params = new URLSearchParams(window.location.search);
  const spectateCode = sanitizeRoomCode(params.get('spectate') || '');
  const roomCode = spectateCode || sanitizeRoomCode(params.get('room') || '');
  const rawRole = (params.get('role') || '').toLowerCase();
  const isSpectator = Boolean(spectateCode) || rawRole === 'spectator';
  const role: PeerRole = isSpectator
    ? 'spectator'
    : rawRole === 'player0' || rawRole === 'p1'
      ? 'player0'
      : 'player1';

  return {
    roomCode,
    role,
    autoSpectate: Boolean(roomCode) && isSpectator,
  };
}

export function App() {
  const initialUrl = useRef(getInitialUrlParams());
  const [activeTab, setActiveTab] = useState<ShellTab>('lobby');
  const [muted, setMuted] = useState(false);
  const [timersEnabled, setTimersEnabled] = useState(true);
  const [includeUnreleased, setIncludeUnreleased] = useState(false);
  const [teamCount, setTeamCount] = useState<1 | 2>(2);
  const [bansPerPhase, setBansPerPhase] = useState(1);
  const [requireStandardPerTeam, setRequireStandardPerTeam] = useState(false);
  const [agentCount, setAgentCount] = useState(() => getAllAgents(true).length);
  const [publicWebUrl, setPublicWebUrl] = useState(() => {
    try {
      return window.localStorage.getItem(PUBLIC_WEB_URL_KEY) || '';
    } catch {
      return '';
    }
  });

  const controllerRef = useRef<DraftController | null>(null);
  const [sessionState, setSessionState] = useState<DraftState | null>(null);
  const [connStatus, setConnStatus] = useState<ConnectionStatus>('idle');
  const [connDetail, setConnDetail] = useState('');
  const [peerCount, setPeerCount] = useState(1);
  const [lastError, setLastError] = useState<string | null>(null);
  const [lobbyError, setLobbyError] = useState<string | null>(null);

  const cleanupController = () => {
    if (controllerRef.current) {
      controllerRef.current.destroy();
      controllerRef.current = null;
    }
    setSessionState(null);
    setConnStatus('idle');
    setConnDetail('');
    setPeerCount(1);
    setLastError(null);
  };

  useEffect(() => {
    const unsub = subscribeAgents(() => {
      setAgentCount(getAllAgents(true).length);
    });
    void initAgentRoster();
    return () => {
      unsub();
      controllerRef.current?.destroy();
    };
  }, []);

  const makeCallbacks = () => ({
    onState: (nextState: DraftState) => {
      setSessionState(nextState);
    },
    onStatus: (status: ConnectionStatus, detail?: string) => {
      setConnStatus(status);
      setConnDetail(detail || '');
    },
    onError: (message: string) => {
      setLastError(message);
      setLobbyError(message);
    },
    onPeerCountChange: (count: number) => {
      setPeerCount(count);
    },
  });

  const handleHostRoom = (params: HostLaunchParams) => {
    cleanupController();
    setLobbyError(null);
    const agents = getAllAgents(params.includeUnreleased);
    const customAgents = getExtraAgentsBeyondBundled();
    const ctrl = createHostDraftController(
      {
        roomCode: params.roomCode,
        p1Name: params.p1Name,
        p2Name: params.p2Name,
        timersEnabled: params.timersEnabled,
        includeUnreleased: params.includeUnreleased,
        teamCount: params.teamCount,
        bansPerPhase: params.bansPerPhase,
        requireStandardPerTeam: params.requireStandardPerTeam,
        customAgents: customAgents.length > 0 ? customAgents : undefined,
      },
      params.hostRole,
      params.hostName,
      agents,
      makeCallbacks(),
      params.serverConfig
    );
    controllerRef.current = ctrl;
  };

  const handleJoinRoom = (params: JoinLaunchParams) => {
    cleanupController();
    setLobbyError(null);
    const ctrl = createClientDraftController(
      params.roomCode,
      params.role,
      params.name,
      makeCallbacks(),
      params.serverConfig
    );
    controllerRef.current = ctrl;
  };

  // Auto-connect if opened with a spectator link (?room=CODE&role=spectator)
  useEffect(() => {
    if (initialUrl.current.autoSpectate && initialUrl.current.roomCode) {
      handleJoinRoom({
        roomCode: initialUrl.current.roomCode,
        role: 'spectator',
        name: 'Spectator',
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleStartLocal = (params: LocalLaunchParams) => {
    cleanupController();
    setLobbyError(null);
    const agents = getAllAgents(params.includeUnreleased);
    const ctrl = createLocalDraftController(
      {
        roomCode: generateRoomCode(),
        p1Name: 'Player 1',
        p2Name: 'Player 2',
        timersEnabled: params.timersEnabled,
        includeUnreleased: params.includeUnreleased,
        teamCount: params.teamCount,
        bansPerPhase: params.bansPerPhase,
        requireStandardPerTeam: params.requireStandardPerTeam,
      },
      agents,
      makeCallbacks()
    );
    controllerRef.current = ctrl;
  };

  const handleChangePublicWebUrl = (url: string) => {
    setPublicWebUrl(url);
    try {
      window.localStorage.setItem(PUBLIC_WEB_URL_KEY, url);
    } catch {
      // ignore
    }
  };

  const handleSendIntent = (intent: ClientIntent) => {
    controllerRef.current?.sendIntent(intent);
  };

  const handleLeaveRoom = () => {
    cleanupController();
    setActiveTab('lobby');
  };

  if (sessionState && controllerRef.current) {
    return (
      <DraftRoom
        state={sessionState}
        mode={controllerRef.current.mode}
        myRole={controllerRef.current.myRole}
        publicWebUrl={publicWebUrl}
        connectionStatus={connStatus}
        connectionDetail={connDetail}
        peerCount={peerCount}
        lastError={lastError}
        muted={muted}
        onToggleMute={() => setMuted((m) => !m)}
        onClearError={() => setLastError(null)}
        onSendIntent={handleSendIntent}
        onLeaveRoom={handleLeaveRoom}
      />
    );
  }

  const isConnectingClient =
    controllerRef.current?.mode === 'client' && connStatus === 'connecting';

  return (
    <AppShell
      activeTab={activeTab}
      onSelectTab={(tab) => {
        if (tab === 'local') {
          handleStartLocal({
            timersEnabled,
            includeUnreleased,
            teamCount,
            bansPerPhase,
            requireStandardPerTeam,
          });
          return;
        }
        setActiveTab(tab);
      }}
      muted={muted}
      onToggleMute={() => setMuted((m) => !m)}
      agentCount={agentCount}
    >
      {lobbyError && (
        <div
          style={{
            maxWidth: 1060,
            margin: '0 auto 18px',
            padding: '12px 16px',
            borderRadius: 14,
            background: 'rgba(60, 18, 18, 0.9)',
            border: '1px solid var(--ban-red)',
            color: '#ffd6d6',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
            fontSize: 13,
          }}
        >
          <span>{lobbyError}</span>
          <button
            type="button"
            className="shiyu-btn"
            style={{ padding: '4px 10px', fontSize: 12 }}
            onClick={() => setLobbyError(null)}
          >
            Dismiss
          </button>
        </div>
      )}

      {isConnectingClient && (
        <div className="modal-backdrop">
          <div className="modal-card" style={{ textAlign: 'center', maxWidth: 400 }}>
            <h3 style={{ margin: '0 0 10px' }}>Connecting to Room...</h3>
            <p style={{ margin: '0 0 18px', color: 'var(--text-grey)', fontSize: 13 }}>
              {connDetail || 'Establishing WebRTC peer connection...'}
            </p>
            <button type="button" className="shiyu-btn" onClick={cleanupController}>
              Cancel
            </button>
          </div>
        </div>
      )}

      {activeTab === 'lobby' && (
        <LobbyView
          initialJoinCode={initialUrl.current.roomCode}
          initialJoinRole={initialUrl.current.role}
          publicWebUrl={publicWebUrl}
          timersEnabled={timersEnabled}
          includeUnreleased={includeUnreleased}
          teamCount={teamCount}
          bansPerPhase={bansPerPhase}
          requireStandardPerTeam={requireStandardPerTeam}
          onChangeTimersEnabled={setTimersEnabled}
          onChangeIncludeUnreleased={setIncludeUnreleased}
          onChangeTeamCount={setTeamCount}
          onChangeBansPerPhase={setBansPerPhase}
          onChangeRequireStandardPerTeam={setRequireStandardPerTeam}
          onChangePublicWebUrl={handleChangePublicWebUrl}
          onHostRoom={handleHostRoom}
          onJoinRoom={handleJoinRoom}
          onStartLocal={handleStartLocal}
        />
      )}

      {activeTab === 'rules' && <RulesView />}
    </AppShell>
  );
}

export default App;
