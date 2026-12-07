import { getAgentAvatarUrl, getAgentById, getAssetUrl } from '../data/agents.ts';
import type { PlayerSide } from '../data/constants.ts';
import type { AgentRecord, DraftSlot, DraftState } from '../engine/types.ts';
import { HeroCard } from './HeroCard.tsx';

interface LiveSquadShowcaseProps {
  state: DraftState;
  previewAgent: AgentRecord | null;
}

export function LiveSquadShowcase({ state, previewAgent }: LiveSquadShowcaseProps) {
  const currentSlot =
    state.status === 'active' || state.status === 'paused'
      ? state.slots[state.currentStepIndex] ?? null
      : null;

  const p1AllSlots = state.slots.filter((s) => s.actor === 'player0');
  const p2AllSlots = state.slots.filter((s) => s.actor === 'player1');

  const renderBanRow = (side: PlayerSide) => {
    const bans = state.slots.filter((s) => s.type === 'ban' && s.actor === side);
    const isLeft = side === 'player0';

    return (
      <div className={`live-bans-side ${isLeft ? 'left' : 'right'}`}>
        {isLeft && <span className="live-bans-label">BANS</span>}
        {bans.map((slot) => {
          const isActive = currentSlot?.step === slot.step;
          const agent = typeof slot.agentId === 'string' ? getAgentById(slot.agentId) : null;
          const showPreviewBan = isActive && currentSlot?.type === 'ban' && previewAgent;

          return (
            <div
              key={slot.step}
              className={`live-ban-slot ${isActive ? 'active' : ''}`}
              title={
                agent
                  ? `Banned #${slot.step}: ${agent.name.en}`
                  : slot.agentId === null
                    ? `Step ${slot.step}: Skipped`
                    : `Ban #${slot.step}`
              }
            >
              <div className="live-ban-slot-inner">
                {agent ? (
                  <img
                    src={getAgentAvatarUrl(agent)}
                    alt={agent.name.en}
                    onError={(e) => {
                      const img = e.currentTarget;
                      if (!img.dataset.fallback) {
                        img.dataset.fallback = '1';
                        img.src = agent.avatarSrc || getAssetUrl('assets/avatar-default.webp');
                      }
                    }}
                  />
                ) : showPreviewBan ? (
                  <img
                    src={getAgentAvatarUrl(showPreviewBan)}
                    alt={showPreviewBan.name.en}
                    style={{ opacity: 0.7 }}
                  />
                ) : slot.agentId === null ? (
                  <svg width="28" height="28" viewBox="0 0 25 25" fill="none" style={{ color: 'var(--ban-red)' }}>
                    <path
                      fill="currentColor"
                      d="M16.732 12.067a.517.517 0 0 1 0 .866L4.703 20.337C4.391 20.53 4 20.29 4 19.905V5.095c0-.384.39-.625.703-.433zM17.67 5c0-.276.21-.5.47-.5h2.391c.259 0 .469.224.469.5v15c0 .276-.21.5-.469.5h-2.392c-.259 0-.469-.224-.469-.5z"
                    />
                  </svg>
                ) : (
                  <p className="live-ban-slot-num">{slot.step}</p>
                )}
              </div>
            </div>
          );
        })}
        {!isLeft && <span className="live-bans-label">BANS</span>}
      </div>
    );
  };

  const renderPills = (sideSlots: DraftSlot[], reversed: boolean) => (
    <div className={`phase-pills-side ${reversed ? 'reversed' : ''}`}>
      {sideSlots.map((slot) => {
        const isActive = currentSlot?.step === slot.step;
        const isFilled = slot.agentId !== undefined;
        return (
          <div
            key={slot.step}
            className={[
              'phase-pill',
              slot.type,
              isFilled ? 'filled' : '',
              isActive ? 'active' : '',
            ]
              .filter(Boolean)
              .join(' ')}
          />
        );
      })}
    </div>
  );

  const renderPlayerFilmstrip = (side: PlayerSide) => {
    const isActiveSide = currentSlot?.actor === side;
    const phase1Picks = state.slots.filter(
      (s) => s.type === 'pick' && s.actor === side && s.phase === 1
    );
    const phase2Picks = state.slots.filter(
      (s) => s.type === 'pick' && s.actor === side && s.phase === 2
    );

    const renderTeamRow = (teamLabel: string, rowSlots: DraftSlot[], baseIdx: number) => (
      <div className="zzz-team-row">
        <div className="zzz-team-badge">
          <div className="zzz-team-badge-num">{teamLabel}</div>
          <div className="zzz-team-badge-label">TEAM</div>
        </div>

        {rowSlots.map((slot, i) => {
          const isActiveSlot = currentSlot?.step === slot.step;
          const lockedAgent =
            typeof slot.agentId === 'string' ? getAgentById(slot.agentId) : null;
          const isPreview = Boolean(
            isActiveSlot && currentSlot?.type === 'pick' && !lockedAgent && previewAgent
          );
          const displayAgent = lockedAgent ?? (isPreview ? previewAgent : null);

          return (
            <HeroCard
              key={slot.step}
              agent={displayAgent}
              slotLabel={`#${slot.step}`}
              isSkipped={slot.agentId === null}
              isActiveSlot={isActiveSlot}
              isPreview={isPreview}
              compact
              animIndex={baseIdx + i}
              showStandardBadge={state.requireStandardPerTeam}
            />
          );
        })}
      </div>
    );

    return (
      <div className={`zzz-filmstrip-panel ${isActiveSide ? 'active-side' : ''}`}>
        <div className="zzz-filmstrip-header">
          <span style={{ fontSize: 13, letterSpacing: '0.06em', color: '#e6e6e6' }}>
            {state.players[side].name.toUpperCase()}
          </span>
          <span
            style={{
              fontSize: 11,
              color: isActiveSide ? 'var(--active-green)' : 'var(--text-grey)',
            }}
          >
            {isActiveSide
              ? currentSlot?.type === 'ban'
                ? 'BANNING...'
                : 'PICKING...'
              : side === 'player0'
                ? 'PLAYER 1'
                : 'PLAYER 2'}
          </span>
        </div>

        {renderTeamRow('01', phase1Picks, side === 'player0' ? 0 : 3)}
        {state.teamCount === 2 &&
          renderTeamRow('02', phase2Picks, side === 'player0' ? 6 : 9)}
      </div>
    );
  };

  return (
    <div className="live-showcase-root">
      {/* Compact Bans + 16-Step Phase Progress Pills */}
      <div className="live-showcase-topstrip">
        {renderBanRow('player0')}

        <div className="live-showcase-center-meta">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            {renderPills(p1AllSlots, false)}
            <span style={{ fontSize: 11, color: 'var(--text-grey)', letterSpacing: '0.08em' }}>
              DRAFT ORDER
            </span>
            {renderPills(p2AllSlots, true)}
          </div>
        </div>

        {renderBanRow('player1')}
      </div>

      {/* ZZZ Menu-Style Filmstrip Hero Showcase for Both Players */}
      <div className="live-squad-grid">
        {renderPlayerFilmstrip('player0')}
        {renderPlayerFilmstrip('player1')}
      </div>
    </div>
  );
}
