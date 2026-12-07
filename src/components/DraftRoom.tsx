import { useEffect, useMemo, useRef, useState } from 'react';
import {
  getAgentById,
  getAgentByIdMap,
  getAllAgents,
  getAssetUrl,
  getRosterVersion,
  subscribeAgents,
} from '../data/agents.ts';
import {
  getCurrentStep,
  getPickRequirementStatus,
  getRemainingTimes,
} from '../engine/draftEngine.ts';
import type { ClientIntent, DraftState, PeerRole } from '../engine/types.ts';
import type { ConnectionStatus } from '../p2p/peerManager.ts';
import { AgentPool } from './AgentPool.tsx';
import { DraftSlotsBoard } from './DraftSlotsBoard.tsx';
import { JudgeControlsBar } from './JudgeControlsBar.tsx';
import { LiveSquadShowcase } from './LiveSquadShowcase.tsx';
import { ReadyModal } from './ReadyModal.tsx';
import { TeamArrangement } from './TeamArrangement.tsx';

interface DraftRoomProps {
  state: DraftState;
  mode: 'host' | 'client' | 'local';
  myRole: PeerRole;
  publicWebUrl: string;
  connectionStatus: ConnectionStatus;
  connectionDetail: string;
  peerCount: number;
  lastError: string | null;
  muted: boolean;
  onToggleMute: () => void;
  onClearError: () => void;
  onSendIntent: (intent: ClientIntent) => void;
  onLeaveRoom: () => void;
}

function formatSeconds(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  return `${totalSec}s`;
}

function formatReserve(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function DraftRoom({
  state,
  mode,
  myRole,
  publicWebUrl,
  connectionStatus,
  connectionDetail,
  peerCount,
  lastError,
  muted,
  onToggleMute,
  onClearError,
  onSendIntent,
  onLeaveRoom,
}: DraftRoomProps) {
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);
  const [confirmSkipOpen, setConfirmSkipOpen] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedSpectator, setCopiedSpectator] = useState(false);
  const [compactBoardMode, setCompactBoardMode] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [rosterTick, setRosterTick] = useState(() => getRosterVersion());
  const prevStatusRef = useRef(state.status);

  useEffect(() => subscribeAgents(() => setRosterTick(getRosterVersion())), []);

  const isDesktop = Boolean(window.zzzDesktop?.isDesktop);
  const isHostOrLocal = mode === 'host' || mode === 'local';
  const agents = useMemo(
    () => getAllAgents(state.includeUnreleased),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [state.includeUnreleased, rosterTick]
  );
  const agentsById = useMemo(
    () => getAgentByIdMap(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rosterTick]
  );
  const currentStep = getCurrentStep(state);

  useEffect(() => {
    setSelectedAgentId(null);
  }, [state.currentStepIndex, state.status]);

  useEffect(() => {
    if (prevStatusRef.current === 'waiting' && state.status === 'active' && !muted) {
      try {
        const audio = new Audio(getAssetUrl('assets/match_found.ogg'));
        audio.volume = 0.25;
        void audio.play().catch(() => {});
      } catch {
        // ignore audio errors
      }
    }
    prevStatusRef.current = state.status;
  }, [state.status, muted]);

  useEffect(() => {
    if (state.status !== 'active' || !state.timersEnabled) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 200);
    return () => window.clearInterval(id);
  }, [state.status, state.timersEnabled, state.turnStartedAt]);

  const remaining = getRemainingTimes(state, nowMs);

  const canActCurrentTurn =
    state.status === 'active' &&
    currentStep !== null &&
    (mode === 'local' || myRole === 'judge' || myRole === currentStep.actor);

  const activeReqStatus = currentStep
    ? getPickRequirementStatus(state, currentStep.actor, agentsById)
    : null;
  const mustPickQualifyingNow = Boolean(activeReqStatus?.mustPickQualifyingNow);

  const effectiveSelectedId =
    canActCurrentTurn ? selectedAgentId : state.selectedPreview?.agentId ?? null;
  const selectedAgent = getAgentById(effectiveSelectedId);

  const handleSelectAgent = (agentId: string | null) => {
    if (!canActCurrentTurn) return;
    setSelectedAgentId(agentId);
    onSendIntent({ type: 'SELECT_PREVIEW', agentId });
  };

  const handleConfirm = () => {
    if (!canActCurrentTurn || !selectedAgentId || !currentStep) return;
    onSendIntent({
      type: 'CONFIRM_ACTION',
      agentId: selectedAgentId,
      actorOverride: mode === 'local' || myRole === 'judge' ? currentStep.actor : undefined,
    });
    setSelectedAgentId(null);
  };

  const handleConfirmSkip = () => {
    if (!canActCurrentTurn || !currentStep) return;
    setConfirmSkipOpen(false);
    onSendIntent({
      type: 'SKIP_TURN',
      actorOverride: mode === 'local' || myRole === 'judge' ? currentStep.actor : undefined,
    });
    setSelectedAgentId(null);
  };

  const handleCoinFlipSwap = () => {
    if (Math.random() < 0.5) {
      onSendIntent({ type: 'HOST_SWAP_PLAYERS' });
    }
  };

  const copyRoomCode = async () => {
    try {
      await navigator.clipboard.writeText(state.roomCode);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // ignore
    }
  };

  const copySpectatorLink = async () => {
    const webBase = !isDesktop
      ? `${window.location.origin}${window.location.pathname}`
      : publicWebUrl.trim();
    let payload: string;
    if (webBase) {
      const url = new URL(webBase);
      url.searchParams.set('room', state.roomCode);
      url.searchParams.set('role', 'spectator');
      payload = url.toString();
    } else {
      payload = `ZZZ Drafter — Spectate Room: ${state.roomCode} (Join As: Spectator)`;
    }
    try {
      await navigator.clipboard.writeText(payload);
      setCopiedSpectator(true);
      window.setTimeout(() => setCopiedSpectator(false), 1800);
    } catch {
      // ignore
    }
  };

  const renderPlayerHeader = (side: 'player0' | 'player1') => {
    const p = state.players[side];
    const reversed = side === 'player0';
    const isActiveTurn = state.status === 'active' && currentStep?.actor === side;
    const activePickMs = isActiveTurn ? remaining.pickRemainingMs : state.pickTimeMs;
    const reserveMs = remaining.reserveRemainingMs[side];
    const req = state.requireStandardPerTeam
      ? getPickRequirementStatus(state, side, agentsById)
      : null;

    return (
      <div
        className={[
          'player-block',
          reversed ? 'reversed' : '',
          isActiveTurn ? 'active-turn' : '',
        ]
          .filter(Boolean)
          .join(' ')}
      >
        <div className="player-nameplate">
          <div className="player-name-text" title={p.name}>
            {p.name}
          </div>
          <div className="player-meta-row">
            <span
              style={{
                width: 8,
                height: 8,
                borderRadius: '50%',
                background: p.connected ? 'var(--active-green)' : '#616161',
              }}
            />
            <span>{side === 'player0' ? 'P1' : 'P2'}</span>
            {myRole === side && (
              <span style={{ color: 'var(--active-green)' }}>(You)</span>
            )}
            {req && (
              <span
                style={{
                  color:
                    state.teamCount === 1
                      ? req.phase1QualifyingPicked >= 1
                        ? 'var(--active-green)'
                        : 'var(--active-pick)'
                      : req.phase1QualifyingPicked >= 1 && req.phase2QualifyingPicked >= 1
                        ? 'var(--active-green)'
                        : 'var(--active-pick)',
                }}
                title="Qualifying A-Rank / Standard S-Rank picks per phase"
              >
                {state.teamCount === 1
                  ? `• A/Std ${req.phase1QualifyingPicked}/1`
                  : `• P1 ${req.phase1QualifyingPicked}/1 • P2 ${req.phase2QualifyingPicked}/1`}
              </span>
            )}
          </div>
        </div>

        {state.timersEnabled ? (
          <div className="player-timers">
            <div
              className={`player-pick-timer ${
                isActiveTurn && activePickMs <= 5000 ? 'urgent' : ''
              }`}
            >
              {isActiveTurn ? formatSeconds(activePickMs) : `${Math.round(state.pickTimeMs / 1000)}s`}
            </div>
            <div
              className={`player-reserve-timer ${
                isActiveTurn && remaining.isUsingReserve ? 'using' : ''
              }`}
              title="Extra reserve bank"
            >
              {formatReserve(reserveMs)}
            </div>
          </div>
        ) : (
          <div style={{ fontSize: 12, color: 'var(--text-grey)', fontFamily: 'var(--font-mono)' }}>
            NO TIMER
          </div>
        )}
      </div>
    );
  };

  const centerStatusLabel = (() => {
    if (state.status === 'waiting') return 'READY CHECK';
    if (state.status === 'paused') return 'PAUSED';
    if (state.status === 'teams') return 'TEAM SETUP';
    if (state.status === 'finished') return 'COMPLETED';
    if (!currentStep) return 'ZZZ DRAFTER';
    return `PHASE ${currentStep.phase} • ${currentStep.step}/${state.slots.length}`;
  })();

  const turnPromptText = (() => {
    if (state.status === 'waiting') return 'Waiting for players to ready up';
    if (state.status === 'paused') return 'Draft paused by host';
    if (!currentStep) return 'Draft complete';
    const actorName = state.players[currentStep.actor].name;
    if (canActCurrentTurn) {
      return currentStep.type === 'ban'
        ? `Ban an agent (${actorName})`
        : `Pick an agent (${actorName})`;
    }
    return `Waiting for ${actorName}...`;
  })();

  const hasWebSpectatorUrl = !isDesktop || Boolean(publicWebUrl.trim());

  return (
    <div className={`draft-room-root ${isDesktop ? 'is-desktop' : ''}`}>
      <div
        className="draft-room-bg"
        style={{ backgroundImage: `url(${getAssetUrl('assets/draft-background.webp')})` }}
      />

      <div className="draft-room-scroll">
        {/* Top Utility Strip */}
        <div className="draft-top-utility">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <button type="button" className="shiyu-btn" onClick={onLeaveRoom}>
              ← Lobby
            </button>

            {mode !== 'local' && (
              <>
                <button type="button" className="shiyu-btn" onClick={copyRoomCode}>
                  Room: <strong style={{ color: 'var(--active-green)', fontFamily: 'var(--font-mono)' }}>{state.roomCode}</strong>
                  <span style={{ fontSize: 11, color: 'var(--text-grey)' }}>
                    {copiedCode ? ' (Copied)' : ' (Copy)'}
                  </span>
                </button>
                <button
                  type="button"
                  className="shiyu-btn"
                  style={{ borderColor: 'var(--active-pick)', color: 'var(--active-pick)' }}
                  onClick={copySpectatorLink}
                >
                  {copiedSpectator
                    ? 'Spectator Copied!'
                    : hasWebSpectatorUrl
                      ? 'Copy Spectator Link'
                      : 'Copy Spectator Info'}
                </button>
              </>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            {(state.status === 'active' || state.status === 'paused' || state.status === 'waiting') && (
              <button
                type="button"
                className="shiyu-btn"
                style={{ padding: '6px 12px', fontSize: 12 }}
                onClick={() => setCompactBoardMode((v) => !v)}
                title="Switch between animated ZZZ Hero Showcase and compact square grid"
              >
                {compactBoardMode ? 'Hero Showcase' : 'Compact Grid'}
              </button>
            )}

            <span
              className="no-drag"
              style={{
                padding: '6px 12px',
                borderRadius: 999,
                background: 'rgba(20,20,20,0.9)',
                border: `1px solid ${
                  connectionStatus === 'connected'
                    ? 'var(--active-green)'
                    : connectionStatus === 'error'
                      ? 'var(--ban-red)'
                      : 'var(--divider)'
                }`,
                fontSize: 12,
                color: 'var(--text-grey)',
              }}
            >
              {connectionDetail || connectionStatus} • Peers: {peerCount} • Role:{' '}
              <strong style={{ color: '#fff' }}>
                {mode === 'local'
                  ? 'Local Host'
                  : myRole === 'player0'
                    ? 'Player 1'
                    : myRole === 'player1'
                      ? 'Player 2'
                      : myRole === 'judge'
                        ? 'Host / Judge'
                        : 'Spectator'}
              </strong>
            </span>

            <button
              type="button"
              className="shiyu-icon-btn"
              title={muted ? 'Unmute audio' : 'Mute audio'}
              onClick={onToggleMute}
            >
              {muted ? '🔇' : '🔊'}
            </button>
          </div>
        </div>

        {/* Toast Error */}
        {lastError && (
          <div
            style={{
              width: '100%',
              maxWidth: 920,
              marginBottom: 10,
              padding: '10px 16px',
              borderRadius: 14,
              background: 'rgba(60, 18, 18, 0.94)',
              border: '1px solid var(--ban-red)',
              color: '#ffd6d6',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              fontSize: 13,
            }}
          >
            <span>{lastError}</span>
            <button
              type="button"
              className="shiyu-btn"
              style={{ padding: '4px 10px', fontSize: 12 }}
              onClick={onClearError}
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Host / Judge Controls */}
        {isHostOrLocal && (
          <JudgeControlsBar
            status={state.status}
            roomCode={state.roomCode}
            canUndo={state.history.length > 0}
            teamCount={state.teamCount}
            bansPerPhase={state.bansPerPhase}
            requireStandardPerTeam={state.requireStandardPerTeam}
            canChangeStructure={state.slots.every((s) => s.agentId === undefined)}
            canToggleStandardRule={state.slots.every(
              (s) => s.type !== 'pick' || s.agentId === undefined
            )}
            onStart={() => onSendIntent({ type: 'HOST_START' })}
            onPause={() => onSendIntent({ type: 'HOST_PAUSE' })}
            onContinue={() => onSendIntent({ type: 'HOST_CONTINUE' })}
            onUndo={() => onSendIntent({ type: 'HOST_UNDO' })}
            onSwapPlayers={() => onSendIntent({ type: 'HOST_SWAP_PLAYERS' })}
            onSetRules={(patch) =>
              onSendIntent({
                type: 'HOST_SET_RULES',
                ...patch,
              })
            }
            onReset={() => onSendIntent({ type: 'HOST_RESET' })}
          />
        )}

        {state.status === 'paused' && (
          <div
            style={{
              marginTop: 10,
              padding: '6px 18px',
              borderRadius: 999,
              background: 'rgba(255, 129, 129, 0.2)',
              border: '1px solid var(--ban-red)',
              color: 'var(--ban-red)',
              fontSize: 13,
              letterSpacing: '0.08em',
            }}
          >
            DRAFT PAUSED
          </div>
        )}

        {/* Main Draft Board Wrapper */}
        <div
          className={`draft-room-board-wrap ${
            state.status === 'paused' ? 'paused' : ''
          }`}
        >
          {/* Player Nameplates & Timers */}
          <div className="draft-players-header">
            {renderPlayerHeader('player0')}
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontSize: 12, color: 'var(--text-grey)', letterSpacing: '0.08em' }}>
                ZZZ DRAFTER
              </div>
              <div
                style={{
                  marginTop: 4,
                  fontSize: 15,
                  fontFamily: 'var(--font-mono)',
                  color:
                    currentStep?.type === 'ban'
                      ? 'var(--ban-red)'
                      : 'var(--active-green)',
                }}
              >
                {centerStatusLabel}
              </div>
              {state.requireStandardPerTeam && (
                <div style={{ marginTop: 2, fontSize: 10, color: 'var(--active-pick)' }}>
                  1 A/STD S PER TEAM
                </div>
              )}
            </div>
            {renderPlayerHeader('player1')}
          </div>

          {/* Live Hero Squad Showcase during draft, or full DraftSlotsBoard summary in Teams/Finished */}
          {(state.status === 'active' || state.status === 'paused' || state.status === 'waiting') &&
          !compactBoardMode ? (
            <LiveSquadShowcase state={state} previewAgent={selectedAgent} />
          ) : (
            <DraftSlotsBoard
              slots={state.slots}
              currentStepIndex={state.currentStepIndex}
              status={state.status}
            />
          )}

          {/* Interactive Confirm / Skip Bar during Picks (Clean banner for spectators) */}
          {(state.status === 'active' || state.status === 'paused' || state.status === 'waiting') && (
            <>
              {myRole === 'spectator' ? (
                <div
                  style={{
                    padding: '8px 22px',
                    borderRadius: 999,
                    background: 'rgba(20, 20, 20, 0.9)',
                    border: '1px solid var(--divider)',
                    fontSize: 15,
                    color: 'var(--active-pick)',
                  }}
                >
                  {turnPromptText}
                </div>
              ) : (
                <div
                  className={`action-confirm-bar ${
                    currentStep?.actor === 'player1' ? 'actor-right' : ''
                  }`}
                >
                  <div className="action-prompt">{turnPromptText}</div>

                  <button
                    type="button"
                    className={`action-confirm-btn ${
                      currentStep?.type === 'ban' ? 'ban' : 'pick'
                    }`}
                    disabled={!canActCurrentTurn || !selectedAgentId}
                    onClick={handleConfirm}
                  >
                    {selectedAgent
                      ? `${currentStep?.type === 'ban' ? 'Ban' : 'Pick'} ${selectedAgent.name.en}`
                      : currentStep?.type === 'ban'
                        ? 'Select Agent to Ban'
                        : 'Select Agent to Pick'}
                  </button>

                  <button
                    type="button"
                    className="action-skip-btn"
                    disabled={!canActCurrentTurn || mustPickQualifyingNow}
                    title={
                      mustPickQualifyingNow
                        ? 'Cannot skip — remaining pick must be an A-Rank or Standard S-Rank'
                        : undefined
                    }
                    onClick={() => setConfirmSkipOpen(true)}
                  >
                    Skip turn
                  </button>
                </div>
              )}

              <AgentPool
                agents={agents}
                slots={state.slots}
                selectedAgentId={effectiveSelectedId}
                canSelect={canActCurrentTurn}
                requireStandardPerTeam={state.requireStandardPerTeam}
                mustPickQualifyingNow={canActCurrentTurn && mustPickQualifyingNow}
                activePhase={activeReqStatus?.activePhase ?? null}
                onSelectAgent={handleSelectAgent}
              />
            </>
          )}

          {/* Post-Draft Team Arrangement (Teams & Finished phases) */}
          {(state.status === 'teams' || state.status === 'finished') && (
            <TeamArrangement
              state={state}
              myRole={myRole}
              isHostOrLocal={isHostOrLocal}
              onSwapTeamSlots={(side, from, to) =>
                onSendIntent({ type: 'SWAP_TEAM_SLOTS', side, from, to })
              }
              onTeamReady={(side, ready) =>
                onSendIntent({ type: 'TEAM_READY', side, ready })
              }
              onResetDraft={() => onSendIntent({ type: 'HOST_RESET' })}
            />
          )}
        </div>
      </div>

      {/* Ready Check Modal (P2P rooms while waiting) */}
      {state.status === 'waiting' && mode !== 'local' && (
        <ReadyModal
          state={state}
          myRole={myRole}
          isHostOrLocal={isHostOrLocal}
          publicWebUrl={publicWebUrl}
          onToggleReady={(ready) => onSendIntent({ type: 'READY', ready })}
          onHostStart={() => onSendIntent({ type: 'HOST_START' })}
          onCoinFlipSwap={handleCoinFlipSwap}
        />
      )}

      {/* Confirm Skip Dialog */}
      {confirmSkipOpen && (
        <div className="modal-backdrop" onClick={() => setConfirmSkipOpen(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 400 }}>
            <div className="modal-header-row">
              <div className="modal-title-group">
                <button
                  type="button"
                  className="modal-close-circle"
                  onClick={() => setConfirmSkipOpen(false)}
                  aria-label="Close"
                >
                  ×
                </button>
                <h3 style={{ margin: 0, fontSize: 20 }}>Skip turn?</h3>
              </div>
            </div>
            <p style={{ margin: '0 0 20px', color: 'var(--text-grey)', fontSize: 14 }}>
              No agent will be {currentStep?.type === 'ban' ? 'banned' : 'picked'} for step{' '}
              {currentStep?.step}.
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button
                type="button"
                className="shiyu-btn"
                onClick={() => setConfirmSkipOpen(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="shiyu-btn shiyu-btn-danger"
                onClick={handleConfirmSkip}
              >
                Skip Turn
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
