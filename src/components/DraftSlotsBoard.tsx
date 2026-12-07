import { getAgentAvatarUrl, getAgentById, getAssetUrl } from '../data/agents.ts';
import type { DraftSlot, DraftStatus } from '../engine/types.ts';

interface DraftSlotsBoardProps {
  slots: DraftSlot[];
  currentStepIndex: number;
  status: DraftStatus;
}

function SkipTurnIcon() {
  return (
    <svg
      className="draft-slot-skip-svg"
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 25 25"
    >
      <path
        fill="currentColor"
        d="M16.732 12.067a.517.517 0 0 1 0 .866L4.703 20.337C4.391 20.53 4 20.29 4 19.905V5.095c0-.384.39-.625.703-.433zM17.67 5c0-.276.21-.5.47-.5h2.391c.259 0 .469.224.469.5v15c0 .276-.21.5-.469.5h-2.392c-.259 0-.469-.224-.469-.5z"
      />
    </svg>
  );
}

export function DraftSlotsBoard({
  slots,
  currentStepIndex,
  status,
}: DraftSlotsBoardProps) {
  const p1Slots = slots.filter((s) => s.actor === 'player0');
  const p2Slots = slots.filter((s) => s.actor === 'player1');
  const activeStepNumber =
    status === 'active' || status === 'paused'
      ? slots[currentStepIndex]?.step ?? null
      : null;

  const renderSideSlots = (sideSlots: DraftSlot[], reversed: boolean) => (
    <div className={`draft-slots-wrap ${reversed ? 'reversed' : ''}`}>
      {sideSlots.map((slot) => {
        const isActive = slot.step === activeStepNumber;
        const isFilled = slot.agentId !== undefined;
        const agent = typeof slot.agentId === 'string' ? getAgentById(slot.agentId) : null;

        return (
          <div
            key={slot.step}
            className={[
              'draft-slot',
              slot.type,
              isActive ? 'active' : '',
              isFilled ? 'filled' : '',
            ]
              .filter(Boolean)
              .join(' ')}
            title={
              agent
                ? `${slot.type.toUpperCase()} #${slot.step}: ${agent.name.en}`
                : slot.agentId === null
                  ? `Step ${slot.step}: Skipped`
                  : `Step ${slot.step}: ${slot.type.toUpperCase()}`
            }
          >
            <div className="draft-slot-inner">
              {slot.agentId === undefined && (
                <p className="draft-slot-number">{slot.step}</p>
              )}
              {slot.agentId === null && <SkipTurnIcon />}
              {agent && (
                <img
                  className={`draft-slot-img ${slot.type === 'ban' ? 'banned' : ''}`}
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
              )}
            </div>
            {agent && slot.type === 'ban' && (
              <span className="draft-slot-ban-badge">BAN</span>
            )}
          </div>
        );
      })}
    </div>
  );

  const renderPills = (sideSlots: DraftSlot[], reversed: boolean) => (
    <div className={`phase-pills-side ${reversed ? 'reversed' : ''}`}>
      {sideSlots.map((slot) => {
        const isActive = slot.step === activeStepNumber;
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

  return (
    <div className="draft-slots-section">
      <div className="phase-pills-row">
        {renderPills(p1Slots, false)}
        <div />
        {renderPills(p2Slots, true)}
      </div>

      <div className="draft-slots-grid">
        {renderSideSlots(p1Slots, false)}
        <div
          style={{
            textAlign: 'center',
            fontSize: 18,
            letterSpacing: '0.1em',
            color: '#e5e5e5',
          }}
        >
          PICKS
        </div>
        {renderSideSlots(p2Slots, true)}
      </div>
    </div>
  );
}
