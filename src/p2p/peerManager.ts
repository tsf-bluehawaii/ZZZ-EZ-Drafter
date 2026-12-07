import Peer, { type DataConnection } from 'peerjs';
import { getAgentByIdMap, mergeExternalAgents } from '../data/agents.ts';
import {
  applyAction,
  createInitialDraftState,
  handleTimerExpiry,
  type CreateDraftOptions,
} from '../engine/draftEngine.ts';
import type {
  AgentRecord,
  ClientIntent,
  DraftState,
  P2PMessage,
  PeerRole,
} from '../engine/types.ts';

export type ConnectionStatus = 'idle' | 'connecting' | 'connected' | 'disconnected' | 'error';

export interface PeerServerConfig {
  host?: string;
  port?: number;
  path?: string;
  secure?: boolean;
}

export interface DraftSessionCallbacks {
  onState: (state: DraftState, serverNowMs: number) => void;
  onStatus: (status: ConnectionStatus, detail?: string) => void;
  onError: (message: string) => void;
  onPeerCountChange?: (count: number) => void;
}

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateRoomCode(length = 6): string {
  let code = '';
  for (let i = 0; i < length; i++) {
    code += ROOM_CODE_ALPHABET[Math.floor(Math.random() * ROOM_CODE_ALPHABET.length)];
  }
  return code;
}

export function sanitizeRoomCode(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 12);
}

export function roomCodeToPeerId(roomCode: string): string {
  return `zzz-drafter-${sanitizeRoomCode(roomCode).toLowerCase()}`;
}

const ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
];

export interface DraftController {
  mode: 'host' | 'client' | 'local';
  roomCode: string;
  myRole: PeerRole;
  sendIntent: (intent: ClientIntent) => void;
  destroy: () => void;
}

export function createLocalDraftController(
  opts: CreateDraftOptions,
  availableAgents: AgentRecord[],
  callbacks: DraftSessionCallbacks
): DraftController {
  let state = createInitialDraftState({
    ...opts,
    p1Name: opts.p1Name || 'Player 1',
    p2Name: opts.p2Name || 'Player 2',
  });
  state = {
    ...state,
    players: {
      player0: { ...state.players.player0, connected: true, ready: true },
      player1: { ...state.players.player1, connected: true, ready: true },
    },
  };

  const validIds = new Set(availableAgents.map((a) => a._id));
  const agentsById = new Map(availableAgents.map((a) => [a._id, a]));
  const emitState = () => callbacks.onState(state, Date.now());

  const tickInterval = window.setInterval(() => {
    if (!state.timersEnabled || state.status !== 'active') return;
    const next = handleTimerExpiry(state, Date.now(), availableAgents);
    if (next !== state) {
      state = next;
      emitState();
    }
  }, 250);

  callbacks.onStatus('connected', 'Local Practice');
  callbacks.onPeerCountChange?.(1);
  emitState();

  return {
    mode: 'local',
    roomCode: state.roomCode,
    myRole: 'judge',
    sendIntent: (intent: ClientIntent) => {
      const res = applyAction(state, intent, 'judge', Date.now(), validIds, agentsById);
      if (res.error) {
        callbacks.onError(res.error);
        return;
      }
      state = res.state;
      emitState();
    },
    destroy: () => {
      window.clearInterval(tickInterval);
    },
  };
}

export function createHostDraftController(
  opts: CreateDraftOptions,
  hostRole: PeerRole,
  hostName: string,
  availableAgents: AgentRecord[],
  callbacks: DraftSessionCallbacks,
  serverConfig?: PeerServerConfig
): DraftController {
  const roomCode = sanitizeRoomCode(opts.roomCode) || generateRoomCode();
  const peerId = roomCodeToPeerId(roomCode);
  const validIds = new Set(availableAgents.map((a) => a._id));
  const agentsById = new Map(availableAgents.map((a) => [a._id, a]));

  let state = createInitialDraftState({
    ...opts,
    roomCode,
    p1Name: hostRole === 'player0' ? hostName : opts.p1Name,
    p2Name: hostRole === 'player1' ? hostName : opts.p2Name,
  });

  if (hostRole === 'player0' || hostRole === 'player1') {
    state = applyAction(
      state,
      { type: 'JOIN', name: hostName, role: hostRole },
      hostRole,
      Date.now(),
      validIds,
      agentsById
    ).state;
  }

  const connections = new Map<string, { conn: DataConnection; role: PeerRole; name: string }>();

  const broadcastState = () => {
    const now = Date.now();
    const msg: P2PMessage = { type: 'STATE_SYNC', state, serverNowMs: now };
    for (const entry of connections.values()) {
      if (entry.conn.open) {
        entry.conn.send(msg);
      }
    }
    callbacks.onState(state, now);
    callbacks.onPeerCountChange?.(connections.size + 1);
  };

  const peerOptions: ConstructorParameters<typeof Peer>[1] = {
    config: { iceServers: ICE_SERVERS },
    ...(serverConfig?.host
      ? {
          host: serverConfig.host,
          port: serverConfig.port ?? 443,
          path: serverConfig.path || '/',
          secure: serverConfig.secure ?? true,
        }
      : {}),
  };

  callbacks.onStatus('connecting', `Opening room ${roomCode}...`);
  const peer = new Peer(peerId, peerOptions);

  peer.on('open', () => {
    callbacks.onStatus('connected', `Hosting ${roomCode}`);
    broadcastState();
  });

  peer.on('connection', (conn) => {
    connections.set(conn.connectionId, { conn, role: 'spectator', name: 'Guest' });

    conn.on('open', () => {
      conn.send({ type: 'STATE_SYNC', state, serverNowMs: Date.now() } satisfies P2PMessage);
      callbacks.onPeerCountChange?.(connections.size + 1);
    });

    conn.on('data', (raw) => {
      const msg = raw as ClientIntent;
      if (!msg || typeof msg !== 'object' || !('type' in msg)) return;
      const meta = connections.get(conn.connectionId);
      if (!meta) return;

      if (msg.type === 'JOIN') {
        let assignedRole: PeerRole = msg.role;
        if (assignedRole === 'judge') {
          assignedRole = 'spectator';
        }
        if (assignedRole === 'player0' || assignedRole === 'player1') {
          const seatTakenByHost = hostRole === assignedRole;
          const seatTakenByOtherPeer = Array.from(connections.entries()).some(
            ([id, entry]) => id !== conn.connectionId && entry.role === assignedRole
          );
          if (seatTakenByHost || seatTakenByOtherPeer) {
            conn.send({
              type: 'ERROR',
              message: `${assignedRole === 'player0' ? 'Player 1' : 'Player 2'} seat is already occupied. Joined as Spectator.`,
            } satisfies P2PMessage);
            assignedRole = 'spectator';
          }
        }
        meta.role = assignedRole;
        meta.name = msg.name || 'Player';
        const res = applyAction(
          state,
          { type: 'JOIN', name: meta.name, role: assignedRole },
          assignedRole,
          Date.now(),
          validIds,
          agentsById
        );
        state = res.state;
        broadcastState();
        return;
      }

      const res = applyAction(state, msg, meta.role, Date.now(), validIds, agentsById);
      if (res.error) {
        conn.send({ type: 'ERROR', message: res.error } satisfies P2PMessage);
        return;
      }
      state = res.state;
      broadcastState();
    });

    const handleDisconnect = () => {
      const meta = connections.get(conn.connectionId);
      connections.delete(conn.connectionId);
      if (meta && (meta.role === 'player0' || meta.role === 'player1')) {
        state = applyAction(
          state,
          { type: 'LEAVE_SEAT' },
          meta.role,
          Date.now(),
          validIds,
          agentsById
        ).state;
      }
      broadcastState();
    };

    conn.on('close', handleDisconnect);
    conn.on('error', handleDisconnect);
  });

  peer.on('error', (err) => {
    const errType = (err as { type?: string })?.type;
    if (errType === 'unavailable-id') {
      callbacks.onStatus('error', `Room code ${roomCode} is already active.`);
      callbacks.onError(`Room code "${roomCode}" is already hosted. Generate a new code or join it.`);
    } else {
      callbacks.onStatus('error', err.message || 'PeerJS host error');
      callbacks.onError(err.message || 'PeerJS host error');
    }
  });

  peer.on('disconnected', () => {
    callbacks.onStatus('disconnected', 'Signaling disconnected — attempting reconnect');
    try {
      peer.reconnect();
    } catch {
      // ignore
    }
  });

  const tickInterval = window.setInterval(() => {
    if (!state.timersEnabled || state.status !== 'active') return;
    const next = handleTimerExpiry(state, Date.now(), availableAgents);
    if (next !== state) {
      state = next;
      broadcastState();
    }
  }, 250);

  const syncInterval = window.setInterval(() => {
    if (state.status === 'active' && connections.size > 0) {
      const now = Date.now();
      const msg: P2PMessage = { type: 'STATE_SYNC', state, serverNowMs: now };
      for (const entry of connections.values()) {
        if (entry.conn.open) entry.conn.send(msg);
      }
    }
  }, 1500);

  return {
    mode: 'host',
    roomCode,
    myRole: hostRole,
    sendIntent: (intent: ClientIntent) => {
      const effectiveRole: PeerRole =
        intent.type.startsWith('HOST_') || hostRole === 'judge' ? 'judge' : hostRole;
      const res = applyAction(state, intent, effectiveRole, Date.now(), validIds, agentsById);
      if (res.error) {
        callbacks.onError(res.error);
        return;
      }
      state = res.state;
      broadcastState();
    },
    destroy: () => {
      window.clearInterval(tickInterval);
      window.clearInterval(syncInterval);
      for (const entry of connections.values()) {
        entry.conn.close();
      }
      connections.clear();
      peer.destroy();
    },
  };
}

export function createClientDraftController(
  rawRoomCode: string,
  role: PeerRole,
  name: string,
  callbacks: DraftSessionCallbacks,
  serverConfig?: PeerServerConfig
): DraftController {
  const roomCode = sanitizeRoomCode(rawRoomCode);
  const hostPeerId = roomCodeToPeerId(roomCode);
  const safeRole: PeerRole = role === 'judge' ? 'spectator' : role;

  let activeConn: DataConnection | null = null;
  let lastOffsetMs = 0;

  const peerOptions: ConstructorParameters<typeof Peer>[1] = {
    config: { iceServers: ICE_SERVERS },
    ...(serverConfig?.host
      ? {
          host: serverConfig.host,
          port: serverConfig.port ?? 443,
          path: serverConfig.path || '/',
          secure: serverConfig.secure ?? true,
        }
      : {}),
  };

  callbacks.onStatus('connecting', `Connecting to room ${roomCode}...`);
  const peer = new Peer(peerOptions);

  peer.on('open', () => {
    const conn = peer.connect(hostPeerId, { reliable: true });
    activeConn = conn;

    conn.on('open', () => {
      callbacks.onStatus('connected', `Connected to ${roomCode}`);
      conn.send({
        type: 'JOIN',
        name:
          name.trim() ||
          (safeRole === 'player0'
            ? 'Player 1'
            : safeRole === 'player1'
              ? 'Player 2'
              : 'Spectator'),
        role: safeRole,
      } satisfies ClientIntent);
    });

    conn.on('data', (raw) => {
      const msg = raw as P2PMessage;
      if (!msg || typeof msg !== 'object' || !('type' in msg)) return;
      if (msg.type === 'STATE_SYNC') {
        if (msg.state.customAgents && msg.state.customAgents.length > 0) {
          mergeExternalAgents(msg.state.customAgents);
        }
        // Keep agent map warm
        void getAgentByIdMap();
        lastOffsetMs = Date.now() - msg.serverNowMs;
        callbacks.onState(msg.state, Date.now() - lastOffsetMs);
      } else if (msg.type === 'ERROR') {
        callbacks.onError(msg.message);
      }
    });

    conn.on('close', () => {
      callbacks.onStatus('disconnected', 'Host closed the room or connection lost.');
    });

    conn.on('error', (err) => {
      callbacks.onStatus('error', err.message || 'Connection error');
      callbacks.onError(err.message || 'Connection error');
    });
  });

  peer.on('error', (err) => {
    const errType = (err as { type?: string })?.type;
    if (errType === 'peer-unavailable') {
      callbacks.onStatus('error', `Room "${roomCode}" not found.`);
      callbacks.onError(
        `Room "${roomCode}" was not found. Verify the room code and make sure the host is online.`
      );
    } else {
      callbacks.onStatus('error', err.message || 'PeerJS connection error');
      callbacks.onError(err.message || 'PeerJS connection error');
    }
  });

  return {
    mode: 'client',
    roomCode,
    myRole: safeRole,
    sendIntent: (intent: ClientIntent) => {
      if (!activeConn || !activeConn.open) {
        callbacks.onError('Not connected to host.');
        return;
      }
      activeConn.send(intent);
    },
    destroy: () => {
      activeConn?.close();
      peer.destroy();
    },
  };
}
