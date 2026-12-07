import {
  buildDraftFlow,
  clampBansPerPhase,
  DEFAULT_PICK_TIME_MS,
  DEFAULT_RESERVE_TIME_MS,
  isQualifyingStandardOrARank,
  type PlayerSide,
} from '../data/constants.ts';
import type {
  AgentRecord,
  ClientIntent,
  DraftSlot,
  DraftState,
  PeerRole,
  PlayerDraftState,
  UndoSnapshot,
} from './types.ts';

export interface CreateDraftOptions {
  roomCode: string;
  p1Name?: string;
  p2Name?: string;
  timersEnabled?: boolean;
  includeUnreleased?: boolean;
  teamCount?: 1 | 2;
  bansPerPhase?: number;
  requireStandardPerTeam?: boolean;
  pickTimeMs?: number;
  reserveTimeMs?: number;
  customAgents?: AgentRecord[];
}

export function createEmptySlots(
  teamCount: 1 | 2 = 2,
  bansPerPhase = 1
): DraftSlot[] {
  return buildDraftFlow(teamCount, bansPerPhase).map((def) => ({
    step: def.step,
    phase: def.phase,
    type: def.type,
    actor: def.actor,
    agentId: undefined,
  }));
}

export function createInitialDraftState(opts: CreateDraftOptions): DraftState {
  const reserveMs = opts.reserveTimeMs ?? DEFAULT_RESERVE_TIME_MS;
  const teamCount: 1 | 2 = opts.teamCount === 1 ? 1 : 2;
  const bansPerPhase = clampBansPerPhase(opts.bansPerPhase ?? 1);
  return {
    roomCode: opts.roomCode.toUpperCase(),
    status: 'waiting',
    currentStepIndex: 0,
    slots: createEmptySlots(teamCount, bansPerPhase),
    players: {
      player0: {
        name: opts.p1Name?.trim() || 'Player 1',
        connected: false,
        ready: false,
        reserveRemainingMs: reserveMs,
        team0: [null, null, null],
        team1: [null, null, null],
        teamReady: false,
      },
      player1: {
        name: opts.p2Name?.trim() || 'Player 2',
        connected: false,
        ready: false,
        reserveRemainingMs: reserveMs,
        team0: [null, null, null],
        team1: [null, null, null],
        teamReady: false,
      },
    },
    timersEnabled: opts.timersEnabled ?? true,
    pickTimeMs: opts.pickTimeMs ?? DEFAULT_PICK_TIME_MS,
    includeUnreleased: opts.includeUnreleased ?? false,
    teamCount,
    bansPerPhase,
    requireStandardPerTeam: opts.requireStandardPerTeam ?? false,
    customAgents: opts.customAgents,
    turnStartedAt: null,
    turnRemainingMsWhenPaused: null,
    selectedPreview: null,
    history: [],
    version: 1,
  };
}

export function getCurrentStep(state: DraftState): DraftSlot | null {
  if (state.currentStepIndex < 0 || state.currentStepIndex >= state.slots.length) {
    return null;
  }
  return state.slots[state.currentStepIndex];
}

export function getUsedAgentIds(state: DraftState): Set<string> {
  const used = new Set<string>();
  for (const slot of state.slots) {
    if (typeof slot.agentId === 'string' && slot.agentId.length > 0) {
      used.add(slot.agentId);
    }
  }
  return used;
}

export interface PickRequirementStatus {
  phase1QualifyingPicked: number;
  phase2QualifyingPicked: number;
  phase1PicksDone: number;
  phase2PicksDone: number;
  qualifyingPicked: number;
  qualifyingRequiredTotal: number;
  picksDone: number;
  picksRemaining: number;
  activePhase: 1 | 2 | null;
  mustPickQualifyingNow: boolean;
}

export function getPickRequirementStatus(
  state: DraftState,
  side: PlayerSide,
  agentsById: Map<string, AgentRecord>
): PickRequirementStatus {
  const sidePickSlots = state.slots.filter((s) => s.type === 'pick' && s.actor === side);
  let picksDone = 0;
  let qualifyingPicked = 0;
  let phase1PicksDone = 0;
  let phase2PicksDone = 0;
  let phase1QualifyingPicked = 0;
  let phase2QualifyingPicked = 0;

  for (const slot of sidePickSlots) {
    const isPhase1 = slot.phase === 1;
    if (slot.agentId !== undefined) {
      picksDone += 1;
      if (isPhase1) phase1PicksDone += 1;
      else phase2PicksDone += 1;

      if (typeof slot.agentId === 'string') {
        const agent = agentsById.get(slot.agentId);
        if (agent && isQualifyingStandardOrARank(agent)) {
          qualifyingPicked += 1;
          if (isPhase1) phase1QualifyingPicked += 1;
          else phase2QualifyingPicked += 1;
        }
      }
    }
  }

  const picksRemaining = Math.max(0, sidePickSlots.length - picksDone);
  const qualifyingRequiredTotal = state.teamCount === 1 ? 1 : 2;
  const current = getCurrentStep(state);
  const isMyPickTurn =
    state.status === 'active' &&
    current !== null &&
    current.type === 'pick' &&
    current.actor === side;

  const activePhase: 1 | 2 | null = isMyPickTurn ? current.phase : null;
  const phasePicksRemaining =
    activePhase === 1 ? Math.max(0, 3 - phase1PicksDone) : activePhase === 2 ? Math.max(0, 3 - phase2PicksDone) : 0;
  const phaseQualifyingPicked =
    activePhase === 1 ? phase1QualifyingPicked : activePhase === 2 ? phase2QualifyingPicked : 0;

  return {
    phase1QualifyingPicked,
    phase2QualifyingPicked,
    phase1PicksDone,
    phase2PicksDone,
    qualifyingPicked,
    qualifyingRequiredTotal,
    picksDone,
    picksRemaining,
    activePhase,
    mustPickQualifyingNow:
      state.requireStandardPerTeam &&
      isMyPickTurn &&
      phasePicksRemaining === 1 &&
      phaseQualifyingPicked === 0,
  };
}

export interface TeamValidationResult {
  team0Qualifying: number;
  team1Qualifying: number;
  team0Valid: boolean;
  team1Valid: boolean;
  allValid: boolean;
}

export function validatePlayerTeams(
  player: PlayerDraftState,
  agentsById: Map<string, AgentRecord>,
  requireStandardPerTeam: boolean,
  teamCount: 1 | 2 = 2
): TeamValidationResult {
  const countQualifying = (ids: (string | null)[]) =>
    ids.reduce((acc, id) => {
      if (!id) return acc;
      const agent = agentsById.get(id);
      return agent && isQualifyingStandardOrARank(agent) ? acc + 1 : acc;
    }, 0);

  const team0Qualifying = countQualifying(player.team0);
  const team1Qualifying = countQualifying(player.team1);
  const team0Valid = !requireStandardPerTeam || team0Qualifying >= 1;
  const team1Valid = teamCount === 1 || !requireStandardPerTeam || team1Qualifying >= 1;

  return {
    team0Qualifying,
    team1Qualifying,
    team0Valid,
    team1Valid,
    allValid: team0Valid && team1Valid,
  };
}

export interface RemainingTimes {
  pickRemainingMs: number;
  reserveRemainingMs: {
    player0: number;
    player1: number;
  };
  isUsingReserve: boolean;
}

export function getRemainingTimes(state: DraftState, nowMs: number): RemainingTimes {
  const baseReserve = {
    player0: state.players.player0.reserveRemainingMs,
    player1: state.players.player1.reserveRemainingMs,
  };

  if (!state.timersEnabled) {
    return {
      pickRemainingMs: state.pickTimeMs,
      reserveRemainingMs: baseReserve,
      isUsingReserve: false,
    };
  }

  const current = getCurrentStep(state);
  if (!current) {
    return {
      pickRemainingMs: 0,
      reserveRemainingMs: baseReserve,
      isUsingReserve: false,
    };
  }

  if (state.status === 'paused') {
    const savedPick = state.turnRemainingMsWhenPaused ?? state.pickTimeMs;
    return {
      pickRemainingMs: Math.max(0, savedPick),
      reserveRemainingMs: baseReserve,
      isUsingReserve: savedPick === 0,
    };
  }

  if (state.status !== 'active' || state.turnStartedAt === null) {
    return {
      pickRemainingMs: state.pickTimeMs,
      reserveRemainingMs: baseReserve,
      isUsingReserve: false,
    };
  }

  const elapsed = Math.max(0, nowMs - state.turnStartedAt);
  const initialPickBank = state.turnRemainingMsWhenPaused ?? state.pickTimeMs;
  const pickRemainingMs = Math.max(0, initialPickBank - elapsed);
  const overflow = Math.max(0, elapsed - initialPickBank);

  const actor = current.actor;
  const activeReserve = Math.max(0, state.players[actor].reserveRemainingMs - overflow);

  return {
    pickRemainingMs,
    reserveRemainingMs: {
      ...baseReserve,
      [actor]: activeReserve,
    },
    isUsingReserve: overflow > 0,
  };
}

function createUndoSnapshot(state: DraftState, remaining: RemainingTimes): UndoSnapshot {
  return {
    status: state.status,
    currentStepIndex: state.currentStepIndex,
    slots: state.slots.map((s) => ({ ...s })),
    reserveRemainingMs: { ...remaining.reserveRemainingMs },
    turnRemainingMsWhenPaused: remaining.pickRemainingMs,
    team0: {
      player0: [...state.players.player0.team0],
      player1: [...state.players.player1.team0],
    },
    team1: {
      player0: [...state.players.player0.team1],
      player1: [...state.players.player1.team1],
    },
    teamReady: {
      player0: state.players.player0.teamReady,
      player1: state.players.player1.teamReady,
    },
  };
}

function populateTeamsFromPicks(
  slots: DraftSlot[],
  side: PlayerSide,
  agentsById: Map<string, AgentRecord>,
  requireStandardPerTeam: boolean
): {
  team0: (string | null)[];
  team1: (string | null)[];
} {
  const phase1Picks = slots
    .filter((s) => s.type === 'pick' && s.actor === side && s.phase === 1 && typeof s.agentId === 'string')
    .map((s) => s.agentId as string);
  const phase2Picks = slots
    .filter((s) => s.type === 'pick' && s.actor === side && s.phase === 2 && typeof s.agentId === 'string')
    .map((s) => s.agentId as string);

  if (requireStandardPerTeam) {
    const p1HasQ = phase1Picks.some((id) => {
      const a = agentsById.get(id);
      return a ? isQualifyingStandardOrARank(a) : false;
    });
    const p2HasQ = phase2Picks.some((id) => {
      const a = agentsById.get(id);
      return a ? isQualifyingStandardOrARank(a) : false;
    });
    if (p1HasQ && p2HasQ) {
      return {
        team0: [phase1Picks[0] ?? null, phase1Picks[1] ?? null, phase1Picks[2] ?? null],
        team1: [phase2Picks[0] ?? null, phase2Picks[1] ?? null, phase2Picks[2] ?? null],
      };
    }
  }

  const picks = [...phase1Picks, ...phase2Picks];
  return {
    team0: [picks[0] ?? null, picks[1] ?? null, picks[2] ?? null],
    team1: [picks[3] ?? null, picks[4] ?? null, picks[5] ?? null],
  };
}

function commitStep(
  state: DraftState,
  agentId: string | null,
  nowMs: number,
  agentsById: Map<string, AgentRecord>
): DraftState {
  const current = getCurrentStep(state);
  if (!current) return state;

  const remaining = getRemainingTimes(state, nowMs);
  const snapshot = createUndoSnapshot(state, remaining);

  const nextSlots = state.slots.map((s, idx) =>
    idx === state.currentStepIndex ? { ...s, agentId } : s
  );

  const nextStepIndex = state.currentStepIndex + 1;
  const isDraftComplete = nextStepIndex >= nextSlots.length;

  const p0Teams = isDraftComplete
    ? populateTeamsFromPicks(nextSlots, 'player0', agentsById, state.requireStandardPerTeam)
    : { team0: state.players.player0.team0, team1: state.players.player0.team1 };
  const p1Teams = isDraftComplete
    ? populateTeamsFromPicks(nextSlots, 'player1', agentsById, state.requireStandardPerTeam)
    : { team0: state.players.player1.team0, team1: state.players.player1.team1 };

  const actor = current.actor;
  const committedReserve = remaining.reserveRemainingMs[actor];

  return {
    ...state,
    status: isDraftComplete ? 'teams' : 'active',
    currentStepIndex: nextStepIndex,
    slots: nextSlots,
    players: {
      player0: {
        ...state.players.player0,
        reserveRemainingMs:
          actor === 'player0' ? committedReserve : state.players.player0.reserveRemainingMs,
        team0: p0Teams.team0,
        team1: p0Teams.team1,
        teamReady: false,
      },
      player1: {
        ...state.players.player1,
        reserveRemainingMs:
          actor === 'player1' ? committedReserve : state.players.player1.reserveRemainingMs,
        team0: p1Teams.team0,
        team1: p1Teams.team1,
        teamReady: false,
      },
    },
    turnStartedAt: isDraftComplete ? null : nowMs,
    turnRemainingMsWhenPaused: null,
    selectedPreview: null,
    history: [...state.history, snapshot],
    version: state.version + 1,
  };
}

export interface ActionResult {
  state: DraftState;
  error?: string;
}

export function applyAction(
  state: DraftState,
  intent: ClientIntent,
  senderRole: PeerRole,
  nowMs: number,
  validAgentIds?: Set<string>,
  agentsById: Map<string, AgentRecord> = new Map()
): ActionResult {
  const isHostOrJudge = senderRole === 'judge';

  switch (intent.type) {
    case 'JOIN': {
      if (intent.role === 'player0' || intent.role === 'player1') {
        const side = intent.role;
        return {
          state: {
            ...state,
            players: {
              ...state.players,
              [side]: {
                ...state.players[side],
                name: intent.name.trim() || state.players[side].name,
                connected: true,
              },
            },
            version: state.version + 1,
          },
        };
      }
      return { state };
    }

    case 'LEAVE_SEAT': {
      if (senderRole === 'player0' || senderRole === 'player1') {
        return {
          state: {
            ...state,
            players: {
              ...state.players,
              [senderRole]: {
                ...state.players[senderRole],
                connected: false,
                ready: state.status === 'waiting' ? false : state.players[senderRole].ready,
              },
            },
            version: state.version + 1,
          },
        };
      }
      return { state };
    }

    case 'SET_NAME': {
      if (senderRole !== 'player0' && senderRole !== 'player1') {
        return { state };
      }
      const trimmed = intent.name.trim();
      if (!trimmed) return { state };
      return {
        state: {
          ...state,
          players: {
            ...state.players,
            [senderRole]: {
              ...state.players[senderRole],
              name: trimmed,
            },
          },
          version: state.version + 1,
        },
      };
    }

    case 'READY': {
      if (senderRole !== 'player0' && senderRole !== 'player1') {
        return { state, error: 'Only players can mark ready.' };
      }
      if (state.status !== 'waiting') {
        return { state };
      }
      const updatedPlayers = {
        ...state.players,
        [senderRole]: {
          ...state.players[senderRole],
          ready: intent.ready,
        },
      };
      const bothReady = updatedPlayers.player0.ready && updatedPlayers.player1.ready;
      return {
        state: {
          ...state,
          players: updatedPlayers,
          status: bothReady ? 'active' : 'waiting',
          turnStartedAt: bothReady ? nowMs : null,
          turnRemainingMsWhenPaused: null,
          version: state.version + 1,
        },
      };
    }

    case 'HOST_START': {
      if (!isHostOrJudge) {
        return { state, error: 'Only the host/judge can force start.' };
      }
      if (state.status !== 'waiting') {
        return { state };
      }
      return {
        state: {
          ...state,
          status: 'active',
          turnStartedAt: nowMs,
          turnRemainingMsWhenPaused: null,
          version: state.version + 1,
        },
      };
    }

    case 'HOST_PAUSE': {
      if (!isHostOrJudge) {
        return { state, error: 'Only the host/judge can pause.' };
      }
      if (state.status !== 'active') {
        return { state };
      }
      const remaining = getRemainingTimes(state, nowMs);
      const current = getCurrentStep(state);
      const activeActor = current?.actor;
      return {
        state: {
          ...state,
          status: 'paused',
          players: activeActor
            ? {
                ...state.players,
                [activeActor]: {
                  ...state.players[activeActor],
                  reserveRemainingMs: remaining.reserveRemainingMs[activeActor],
                },
              }
            : state.players,
          turnStartedAt: null,
          turnRemainingMsWhenPaused: remaining.pickRemainingMs,
          version: state.version + 1,
        },
      };
    }

    case 'HOST_CONTINUE': {
      if (!isHostOrJudge) {
        return { state, error: 'Only the host/judge can continue.' };
      }
      if (state.status !== 'paused') {
        return { state };
      }
      return {
        state: {
          ...state,
          status: 'active',
          turnStartedAt: nowMs,
          version: state.version + 1,
        },
      };
    }

    case 'SELECT_PREVIEW': {
      if (state.status !== 'active') return { state };
      const current = getCurrentStep(state);
      if (!current) return { state };
      if (!isHostOrJudge && senderRole !== current.actor) {
        return { state };
      }
      if (intent.agentId !== null) {
        const used = getUsedAgentIds(state);
        if (used.has(intent.agentId)) return { state };
      }
      return {
        state: {
          ...state,
          selectedPreview:
            intent.agentId === null
              ? null
              : { actor: current.actor, agentId: intent.agentId },
          version: state.version + 1,
        },
      };
    }

    case 'CONFIRM_ACTION': {
      if (state.status !== 'active') {
        return { state, error: 'Draft is not currently active.' };
      }
      const current = getCurrentStep(state);
      if (!current) {
        return { state, error: 'All draft phases are complete.' };
      }
      const actingAs =
        isHostOrJudge && intent.actorOverride ? intent.actorOverride : senderRole;
      if (actingAs !== current.actor && !isHostOrJudge) {
        return { state, error: `It is currently ${current.actor}'s turn.` };
      }
      if (validAgentIds && !validAgentIds.has(intent.agentId)) {
        return { state, error: 'Selected agent is not available in this pool.' };
      }
      const used = getUsedAgentIds(state);
      if (used.has(intent.agentId)) {
        return { state, error: 'This agent has already been banned or picked.' };
      }

      // Enforce A-Rank / Standard S-Rank requirement per phase (1 per team of 3)
      if (current.type === 'pick' && state.requireStandardPerTeam) {
        const reqStatus = getPickRequirementStatus(state, current.actor, agentsById);
        if (reqStatus.mustPickQualifyingNow) {
          const pickedAgent = agentsById.get(intent.agentId);
          if (!pickedAgent || !isQualifyingStandardOrARank(pickedAgent)) {
            return {
              state,
              error: `Ruleset requires 1 A-Rank or Standard S-Rank in Phase ${reqStatus.activePhase ?? ''} — your final pick of this phase must be an A-Rank or Standard S-Rank agent.`,
            };
          }
        }
      }

      return { state: commitStep(state, intent.agentId, nowMs, agentsById) };
    }

    case 'SKIP_TURN': {
      if (state.status !== 'active') {
        return { state, error: 'Draft is not currently active.' };
      }
      const current = getCurrentStep(state);
      if (!current) {
        return { state, error: 'All draft phases are complete.' };
      }
      const actingAs =
        isHostOrJudge && intent.actorOverride ? intent.actorOverride : senderRole;
      if (actingAs !== current.actor && !isHostOrJudge) {
        return { state, error: `It is currently ${current.actor}'s turn.` };
      }

      if (current.type === 'pick' && state.requireStandardPerTeam) {
        const reqStatus = getPickRequirementStatus(state, current.actor, agentsById);
        if (reqStatus.mustPickQualifyingNow) {
          return {
            state,
            error: `Cannot skip — your final pick of Phase ${reqStatus.activePhase ?? ''} must be an A-Rank or Standard S-Rank agent.`,
          };
        }
      }

      return { state: commitStep(state, null, nowMs, agentsById) };
    }

    case 'HOST_UNDO': {
      if (!isHostOrJudge) {
        return { state, error: 'Only the host/judge can undo.' };
      }
      if (state.history.length === 0) {
        return { state };
      }
      const last = state.history[state.history.length - 1];
      return {
        state: {
          ...state,
          status: last.status === 'active' ? 'active' : last.status,
          currentStepIndex: last.currentStepIndex,
          slots: last.slots.map((s) => ({ ...s })),
          players: {
            player0: {
              ...state.players.player0,
              reserveRemainingMs: last.reserveRemainingMs.player0,
              team0: [...last.team0.player0],
              team1: [...last.team1.player0],
              teamReady: last.teamReady.player0,
            },
            player1: {
              ...state.players.player1,
              reserveRemainingMs: last.reserveRemainingMs.player1,
              team0: [...last.team0.player1],
              team1: [...last.team1.player1],
              teamReady: last.teamReady.player1,
            },
          },
          turnStartedAt: last.status === 'active' ? nowMs : null,
          turnRemainingMsWhenPaused: last.turnRemainingMsWhenPaused,
          selectedPreview: null,
          history: state.history.slice(0, -1),
          version: state.version + 1,
        },
      };
    }

    case 'HOST_SWAP_PLAYERS': {
      if (!isHostOrJudge) {
        return { state, error: 'Only the host/judge can swap players.' };
      }
      if (state.status !== 'waiting' && state.status !== 'paused' && state.status !== 'active') {
        return { state };
      }
      const p0 = state.players.player0;
      const p1 = state.players.player1;
      return {
        state: {
          ...state,
          players: {
            player0: { ...p1 },
            player1: { ...p0 },
          },
          version: state.version + 1,
        },
      };
    }

    case 'HOST_RESET': {
      if (!isHostOrJudge) {
        return { state, error: 'Only the host/judge can reset.' };
      }
      const fresh = createInitialDraftState({
        roomCode: state.roomCode,
        p1Name: state.players.player0.name,
        p2Name: state.players.player1.name,
        timersEnabled: state.timersEnabled,
        includeUnreleased: state.includeUnreleased,
        teamCount: state.teamCount,
        bansPerPhase: state.bansPerPhase,
        requireStandardPerTeam: state.requireStandardPerTeam,
        pickTimeMs: state.pickTimeMs,
        reserveTimeMs: DEFAULT_RESERVE_TIME_MS,
        customAgents: state.customAgents,
      });
      return {
        state: {
          ...fresh,
          players: {
            player0: {
              ...fresh.players.player0,
              connected: state.players.player0.connected,
            },
            player1: {
              ...fresh.players.player1,
              connected: state.players.player1.connected,
            },
          },
          version: state.version + 1,
        },
      };
    }

    case 'HOST_SET_STANDARD_RULE': {
      if (!isHostOrJudge) {
        return { state, error: 'Only the host/judge can change ruleset options.' };
      }
      const hasAnyPicks = state.slots.some((s) => s.type === 'pick' && s.agentId !== undefined);
      if (hasAnyPicks) {
        return {
          state,
          error: 'Reset the draft before changing the A-Rank / Standard S-Rank rule after picks begin.',
        };
      }
      return {
        state: {
          ...state,
          requireStandardPerTeam: intent.enabled,
          version: state.version + 1,
        },
      };
    }

    case 'HOST_SET_RULES': {
      if (!isHostOrJudge) {
        return { state, error: 'Only the host/judge can change ruleset options.' };
      }
      const nextTeamCount = intent.teamCount ?? state.teamCount;
      const nextBansPerPhase =
        intent.bansPerPhase !== undefined
          ? clampBansPerPhase(intent.bansPerPhase)
          : state.bansPerPhase;
      const nextRequireStd = intent.requireStandardPerTeam ?? state.requireStandardPerTeam;

      const structureChanged =
        nextTeamCount !== state.teamCount || nextBansPerPhase !== state.bansPerPhase;
      const hasAnyActions = state.slots.some((s) => s.agentId !== undefined);
      const hasAnyPicks = state.slots.some((s) => s.type === 'pick' && s.agentId !== undefined);

      if (structureChanged && hasAnyActions) {
        return {
          state,
          error: 'Reset the draft before changing team count or ban count after actions begin.',
        };
      }
      if (!structureChanged && hasAnyPicks && nextRequireStd !== state.requireStandardPerTeam) {
        return {
          state,
          error: 'Reset the draft before changing the A-Rank / Standard S-Rank rule after picks begin.',
        };
      }

      return {
        state: {
          ...state,
          teamCount: nextTeamCount,
          bansPerPhase: nextBansPerPhase,
          requireStandardPerTeam: nextRequireStd,
          slots: structureChanged
            ? createEmptySlots(nextTeamCount, nextBansPerPhase)
            : state.slots,
          currentStepIndex: structureChanged ? 0 : state.currentStepIndex,
          selectedPreview: structureChanged ? null : state.selectedPreview,
          version: state.version + 1,
        },
      };
    }

    case 'SWAP_TEAM_SLOTS': {
      if (state.status !== 'teams') {
        return { state };
      }
      if (!isHostOrJudge && senderRole !== intent.side) {
        return { state, error: 'You can only rearrange your own teams.' };
      }
      const player = state.players[intent.side];
      if (player.teamReady) {
        return { state, error: 'Unready before editing your teams.' };
      }
      const nextTeam0 = [...player.team0];
      const nextTeam1 = [...player.team1];
      const getArr = (t: 0 | 1) => (t === 0 ? nextTeam0 : nextTeam1);
      const fromArr = getArr(intent.from.team);
      const toArr = getArr(intent.to.team);

      if (
        intent.from.index < 0 ||
        intent.from.index > 2 ||
        intent.to.index < 0 ||
        intent.to.index > 2
      ) {
        return { state, error: 'Invalid team slot index.' };
      }

      if (state.teamCount === 1 && (intent.from.team === 1 || intent.to.team === 1)) {
        return { state, error: 'Team 02 is not active in 1 Team (3v3) mode.' };
      }

      const temp = fromArr[intent.from.index];
      fromArr[intent.from.index] = toArr[intent.to.index];
      toArr[intent.to.index] = temp;

      return {
        state: {
          ...state,
          players: {
            ...state.players,
            [intent.side]: {
              ...player,
              team0: nextTeam0,
              team1: nextTeam1,
            },
          },
          version: state.version + 1,
        },
      };
    }

    case 'TEAM_READY': {
      if (state.status !== 'teams') {
        return { state };
      }
      if (!isHostOrJudge && senderRole !== intent.side) {
        return { state, error: 'You can only ready your own team.' };
      }
      if (intent.ready && state.requireStandardPerTeam) {
        const validation = validatePlayerTeams(
          state.players[intent.side],
          agentsById,
          true,
          state.teamCount
        );
        if (!validation.allValid) {
          return {
            state,
            error:
              state.teamCount === 1
                ? '01 TEAM must include at least 1 A-Rank or Standard S-Rank agent.'
                : 'Each team (01 TEAM & 02 TEAM) must include at least 1 A-Rank or Standard S-Rank agent.',
          };
        }
      }
      const nextPlayers = {
        ...state.players,
        [intent.side]: {
          ...state.players[intent.side],
          teamReady: intent.ready,
        },
      };
      const bothReady = nextPlayers.player0.teamReady && nextPlayers.player1.teamReady;
      return {
        state: {
          ...state,
          status: bothReady ? 'finished' : 'teams',
          players: nextPlayers,
          version: state.version + 1,
        },
      };
    }
  }
}

export function handleTimerExpiry(
  state: DraftState,
  nowMs: number,
  availableAgents: AgentRecord[],
  rng: () => number = Math.random
): DraftState {
  if (!state.timersEnabled || state.status !== 'active') {
    return state;
  }
  const current = getCurrentStep(state);
  if (!current) return state;

  const remaining = getRemainingTimes(state, nowMs);
  const actorReserve = remaining.reserveRemainingMs[current.actor];
  if (remaining.pickRemainingMs > 0 || actorReserve > 0) {
    return state;
  }

  const agentsById = new Map<string, AgentRecord>(availableAgents.map((a) => [a._id, a]));

  if (current.type === 'ban') {
    return commitStep(state, null, nowMs, agentsById);
  }

  const used = getUsedAgentIds(state);
  let candidates = availableAgents.filter((a) => !used.has(a._id));

  if (state.requireStandardPerTeam) {
    const reqStatus = getPickRequirementStatus(state, current.actor, agentsById);
    if (reqStatus.mustPickQualifyingNow) {
      const qualifyingCandidates = candidates.filter((a) => isQualifyingStandardOrARank(a));
      if (qualifyingCandidates.length > 0) {
        candidates = qualifyingCandidates;
      }
    }
  }

  if (candidates.length === 0) {
    return commitStep(state, null, nowMs, agentsById);
  }
  const idx = Math.floor(rng() * candidates.length) % candidates.length;
  return commitStep(state, candidates[idx]._id, nowMs, agentsById);
}
