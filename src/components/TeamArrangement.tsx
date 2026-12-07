import { useState } from 'react';
import { getAgentById, getAgentByIdMap } from '../data/agents.ts';
import type { PlayerSide } from '../data/constants.ts';
import { validatePlayerTeams } from '../engine/draftEngine.ts';
import type { DraftState, PeerRole } from '../engine/types.ts';
import { HeroCard } from './HeroCard.tsx';

interface TeamArrangementProps {
  state: DraftState;
  myRole: PeerRole;
  isHostOrLocal: boolean;
  onSwapTeamSlots: (
    side: PlayerSide,
    from: { team: 0 | 1; index: number },
    to: { team: 0 | 1; index: number }
  ) => void;
  onTeamReady: (side: PlayerSide, ready: boolean) => void;
  onResetDraft: () => void;
}

interface SelectedSlot {
  side: PlayerSide;
  team: 0 | 1;
  index: number;
}

export function TeamArrangement({
  state,
  myRole,
  isHostOrLocal,
  onSwapTeamSlots,
  onTeamReady,
  onResetDraft,
}: TeamArrangementProps) {
  const [selectedSlot, setSelectedSlot] = useState<SelectedSlot | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);

  const agentsById = getAgentByIdMap();

  const canEditSide = (side: PlayerSide) =>
    state.status === 'teams' &&
    !state.players[side].teamReady &&
    (isHostOrLocal || myRole === side);

  const handleCardClick = (side: PlayerSide, team: 0 | 1, index: number) => {
    if (!canEditSide(side)) return;
    if (!selectedSlot || selectedSlot.side !== side) {
      setSelectedSlot({ side, team, index });
      return;
    }
    if (selectedSlot.team === team && selectedSlot.index === index) {
      setSelectedSlot(null);
      return;
    }
    onSwapTeamSlots(
      side,
      { team: selectedSlot.team, index: selectedSlot.index },
      { team, index }
    );
    setSelectedSlot(null);
  };

  const copySummary = async () => {
    const fmtTeam = (ids: (string | null)[]) =>
      ids.map((id) => getAgentById(id)?.name.en ?? 'Empty').join(' / ');
    const bansP1 = state.slots
      .filter((s) => s.type === 'ban' && s.actor === 'player0')
      .map((s) => (s.agentId ? getAgentById(s.agentId)?.name.en : 'Skipped'))
      .join(', ');
    const bansP2 = state.slots
      .filter((s) => s.type === 'ban' && s.actor === 'player1')
      .map((s) => (s.agentId ? getAgentById(s.agentId)?.name.en : 'Skipped'))
      .join(', ');

    const lines = [
      `**ZZZ DRAFTER — Room ${state.roomCode}**`,
      state.teamCount === 1
        ? `• **${state.players.player0.name}** | Bans: \`${bansP1}\` | Team 01: \`${fmtTeam(state.players.player0.team0)}\``
        : `• **${state.players.player0.name}** | Bans: \`${bansP1}\` | Team 01: \`${fmtTeam(state.players.player0.team0)}\` | Team 02: \`${fmtTeam(state.players.player0.team1)}\``,
      state.teamCount === 1
        ? `• **${state.players.player1.name}** | Bans: \`${bansP2}\` | Team 01: \`${fmtTeam(state.players.player1.team0)}\``
        : `• **${state.players.player1.name}** | Bans: \`${bansP2}\` | Team 01: \`${fmtTeam(state.players.player1.team0)}\` | Team 02: \`${fmtTeam(state.players.player1.team1)}\``,
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedSummary(true);
      window.setTimeout(() => setCopiedSummary(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const renderTeamCards = (
    side: PlayerSide,
    team: 0 | 1,
    slots: (string | null)[],
    isTeamValid: boolean
  ) => (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
      <div className="zzz-team-row">
        <div className="zzz-team-badge">
          <div className="zzz-team-badge-num">{team === 0 ? '01' : '02'}</div>
          <div className="zzz-team-badge-label">TEAM</div>
        </div>

        {slots.map((agentId, idx) => {
          const agent = getAgentById(agentId);
          const editable = canEditSide(side);
          const isSelected =
            selectedSlot?.side === side &&
            selectedSlot.team === team &&
            selectedSlot.index === idx;

          return (
            <HeroCard
              key={`${side}-${team}-${idx}`}
              agent={agent}
              editable={editable}
              isSelectedSwap={isSelected}
              animIndex={team * 3 + idx}
              showStandardBadge={state.requireStandardPerTeam}
              onClick={() => handleCardClick(side, team, idx)}
            />
          );
        })}
      </div>

      {state.requireStandardPerTeam && (
        <div
          style={{
            fontSize: 11,
            padding: '2px 10px',
            borderRadius: 999,
            border: `1px solid ${isTeamValid ? 'var(--active-green)' : 'var(--ban-red)'}`,
            color: isTeamValid ? 'var(--active-green)' : 'var(--ban-red)',
          }}
        >
          {team === 0 ? '01 TEAM' : '02 TEAM'}:{' '}
          {isTeamValid ? '✓ Has A-Rank / Standard S-Rank' : 'Needs 1 A-Rank or Standard S-Rank'}
        </div>
      )}
    </div>
  );

  return (
    <div className="teams-phase-wrapper">
      {(['player0', 'player1'] as PlayerSide[]).map((side) => {
        const player = state.players[side];
        const validation = validatePlayerTeams(
          player,
          agentsById,
          state.requireStandardPerTeam,
          state.teamCount
        );
        const canToggleReady =
          state.status === 'teams' &&
          (isHostOrLocal || myRole === side) &&
          (player.teamReady || validation.allValid);

        return (
          <div key={side} className="teams-player-section zzz-filmstrip-panel">
            <div className="teams-player-header" style={{ position: 'relative', zIndex: 2 }}>
              <div>
                <div style={{ fontSize: 22, textTransform: 'uppercase' }}>{player.name}</div>
                <div style={{ fontSize: 12, color: 'var(--text-grey)' }}>
                  {side === 'player0' ? 'Player 1' : 'Player 2'} •{' '}
                  {canEditSide(side)
                    ? state.teamCount === 1
                      ? 'Click any two cards to reorder Team 01'
                      : 'Click any two cards to swap between Team 01 & Team 02'
                    : player.teamReady
                      ? 'Teams locked & ready'
                      : 'Viewing teams'}
                </div>
              </div>

              <button
                type="button"
                className={`shiyu-btn ${player.teamReady ? 'shiyu-btn-primary' : ''}`}
                disabled={!canToggleReady}
                title={
                  !validation.allValid
                    ? state.teamCount === 1
                      ? '01 TEAM must include at least 1 A-Rank or Standard S-Rank agent'
                      : 'Each team (01 & 02) must include at least 1 A-Rank or Standard S-Rank agent'
                    : undefined
                }
                style={{ minWidth: 180, height: 42 }}
                onClick={() => onTeamReady(side, !player.teamReady)}
              >
                {player.teamReady ? 'Ready ✓' : 'Mark Teams Ready'}
              </button>
            </div>

            <div className="teams-rows-grid" style={{ position: 'relative', zIndex: 2 }}>
              {renderTeamCards(side, 0, player.team0, validation.team0Valid)}
              {state.teamCount === 2 &&
                renderTeamCards(side, 1, player.team1, validation.team1Valid)}
            </div>
          </div>
        );
      })}

      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <button type="button" className="shiyu-btn" onClick={copySummary}>
          {copiedSummary ? 'Copied Discord Summary!' : 'Copy Discord Summary'}
        </button>
        {isHostOrLocal && (
          <button type="button" className="shiyu-btn shiyu-btn-primary" onClick={onResetDraft}>
            Start New Draft
          </button>
        )}
      </div>
    </div>
  );
}
