import type { PhaseType, PlayerSide } from '../data/constants.ts';

export type PeerRole = PlayerSide | 'judge' | 'spectator';

export type DraftStatus = 'waiting' | 'active' | 'paused' | 'teams' | 'finished';

export interface AgentRecord {
  _id: string;
  enkaId: string;
  name: {
    en: string;
    ru?: string;
  };
  rarity: number; // 3 = A-rank, 4 = S-rank
  attribute: number;
  specialty: number;
  faction: number;
  hasPotential?: boolean;
  isReleased: boolean;
  avatarSrc: string;
  halfPortraitSrc: string;
}

export interface DraftSlot {
  step: number;
  phase: 1 | 2;
  type: PhaseType;
  actor: PlayerSide;
  /** undefined = pending, null = skipped, string = agent _id */
  agentId?: string | null;
}

export interface PlayerDraftState {
  name: string;
  connected: boolean;
  ready: boolean;
  reserveRemainingMs: number;
  team0: (string | null)[];
  team1: (string | null)[];
  teamReady: boolean;
}

export interface UndoSnapshot {
  status: DraftStatus;
  currentStepIndex: number;
  slots: DraftSlot[];
  reserveRemainingMs: {
    player0: number;
    player1: number;
  };
  turnRemainingMsWhenPaused: number | null;
  team0: {
    player0: (string | null)[];
    player1: (string | null)[];
  };
  team1: {
    player0: (string | null)[];
    player1: (string | null)[];
  };
  teamReady: {
    player0: boolean;
    player1: boolean;
  };
}

export interface DraftState {
  roomCode: string;
  status: DraftStatus;
  currentStepIndex: number; // 0..15 (or 16 when all slots completed)
  slots: DraftSlot[];
  players: {
    player0: PlayerDraftState;
    player1: PlayerDraftState;
  };
  timersEnabled: boolean;
  pickTimeMs: number;
  includeUnreleased: boolean;
  /** Number of teams per player: 1 (3v3) or 2 (6v6) */
  teamCount: 1 | 2;
  /** Bans per side per phase/team (0..4, default 1) */
  bansPerPhase: number;
  /** Require at least 1 A-Rank or Standard/Designated S-Rank per team */
  requireStandardPerTeam: boolean;
  /** Optional extra agents synced from host if host updated their roster */
  customAgents?: AgentRecord[];
  turnStartedAt: number | null;
  turnRemainingMsWhenPaused: number | null;
  selectedPreview: { actor: PlayerSide; agentId: string } | null;
  history: UndoSnapshot[];
  version: number;
}

export type ClientIntent =
  | { type: 'JOIN'; name: string; role: PeerRole }
  | { type: 'LEAVE_SEAT' }
  | { type: 'SET_NAME'; name: string }
  | { type: 'READY'; ready: boolean }
  | { type: 'SELECT_PREVIEW'; agentId: string | null }
  | { type: 'CONFIRM_ACTION'; agentId: string; actorOverride?: PlayerSide }
  | { type: 'SKIP_TURN'; actorOverride?: PlayerSide }
  | { type: 'HOST_START' }
  | { type: 'HOST_PAUSE' }
  | { type: 'HOST_CONTINUE' }
  | { type: 'HOST_UNDO' }
  | { type: 'HOST_SWAP_PLAYERS' }
  | { type: 'HOST_RESET' }
  | { type: 'HOST_SET_STANDARD_RULE'; enabled: boolean }
  | {
      type: 'HOST_SET_RULES';
      requireStandardPerTeam?: boolean;
      teamCount?: 1 | 2;
      bansPerPhase?: number;
    }
  | {
      type: 'SWAP_TEAM_SLOTS';
      side: PlayerSide;
      from: { team: 0 | 1; index: number };
      to: { team: 0 | 1; index: number };
    }
  | { type: 'TEAM_READY'; side: PlayerSide; ready: boolean };

export type P2PMessage =
  | ClientIntent
  | { type: 'STATE_SYNC'; state: DraftState; serverNowMs: number }
  | { type: 'ERROR'; message: string };
