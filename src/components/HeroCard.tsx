import { useState, type CSSProperties } from 'react';
import { getAgentPortraitUrl, getAssetUrl } from '../data/agents.ts';
import {
  ATTRIBUTE_BY_ID,
  FACTION_GRADIENTS,
  isQualifyingStandardOrARank,
  SPECIALTY_BY_ID,
} from '../data/constants.ts';
import type { AgentRecord } from '../engine/types.ts';

interface HeroCardProps {
  agent: AgentRecord | null;
  slotLabel?: string;
  isSkipped?: boolean;
  isActiveSlot?: boolean;
  isPreview?: boolean;
  isSelectedSwap?: boolean;
  editable?: boolean;
  compact?: boolean;
  slantRight?: boolean;
  animIndex?: number;
  showStandardBadge?: boolean;
  onClick?: () => void;
}

export function HeroCard({
  agent,
  slotLabel,
  isSkipped = false,
  isActiveSlot = false,
  isPreview = false,
  isSelectedSwap = false,
  editable = false,
  compact = false,
  slantRight = false,
  animIndex = 0,
  showStandardBadge = false,
  onClick,
}: HeroCardProps) {
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, px: 0, py: 0 });

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!agent) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2; // -1..1
    const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    setTilt({
      rx: -ny * 5.5,
      ry: nx * 6.5,
      px: -nx * 6,
      py: -ny * 4,
    });
  };

  const handleMouseLeave = () => {
    setTilt({ rx: 0, ry: 0, px: 0, py: 0 });
  };

  const gradient = agent
    ? FACTION_GRADIENTS[agent.faction] ?? FACTION_GRADIENTS[-1]
    : FACTION_GRADIENTS[-1];
  const attrMeta = agent ? ATTRIBUTE_BY_ID[agent.attribute] : undefined;
  const specMeta = agent ? SPECIALTY_BY_ID[agent.specialty] : undefined;
  const watermark = (agent?.name.en ?? 'EMPTY').toUpperCase();
  const isQualifying = agent ? isQualifyingStandardOrARank(agent) : false;

  const styleVars = {
    '--tilt-x': `${tilt.rx.toFixed(2)}deg`,
    '--tilt-y': `${tilt.ry.toFixed(2)}deg`,
    '--pan-x': `${tilt.px.toFixed(1)}px`,
    '--pan-y': `${tilt.py.toFixed(1)}px`,
    '--idle-delay': `${-(animIndex * 0.75).toFixed(2)}s`,
  } as CSSProperties;

  return (
    <div className="zzz-hero-card-perspective">
      <div
        className={[
          'zzz-hero-card',
          compact ? 'compact' : '',
          slantRight ? 'slant-right' : '',
          editable ? 'editable' : '',
          isActiveSlot && !isPreview ? 'active-slot' : '',
          isPreview ? 'preview-slot' : '',
          isSelectedSwap ? 'selected-swap' : '',
        ]
          .filter(Boolean)
          .join(' ')}
        style={styleVars}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        onClick={onClick}
        title={
          editable
            ? 'Click two slots to swap team positions'
            : agent
              ? agent.name.en
              : slotLabel || 'Empty slot'
        }
      >
        <div
          className="zzz-hero-bg"
          style={{
            background: agent ? gradient : 'linear-gradient(180deg, #1b1b1e, #121214)',
          }}
        />
        <div className="zzz-hero-halftone" />

        {agent && (
          <>
            <div className="zzz-hero-watermark-wrap">
              <span className="zzz-hero-watermark">
                {watermark} {watermark} {watermark}{' '}
              </span>
            </div>
            <div className="zzz-hero-sheen" />
          </>
        )}

        {isPreview && (
          <span
            className="zzz-hero-top-pill"
            style={{
              background: 'rgba(195, 255, 0, 0.94)',
              color: '#0b0b0b',
            }}
          >
            SELECTING
          </span>
        )}

        {!isPreview && showStandardBadge && agent && isQualifying && (
          <span
            className="zzz-hero-top-pill"
            style={{
              background: 'rgba(195, 255, 0, 0.92)',
              color: '#0b0b0b',
            }}
          >
            {agent.rarity === 3 ? 'A-RANK' : 'STD S'}
          </span>
        )}

        {!isPreview && !showStandardBadge && slotLabel && agent && (
          <span
            className="zzz-hero-top-pill"
            style={{
              background: 'rgba(12, 12, 14, 0.78)',
              color: '#d4d4d4',
              border: '1px solid #3c3c40',
            }}
          >
            {slotLabel}
          </span>
        )}

        {agent ? (
          <div className="zzz-hero-portrait-stage">
            <img
              key={agent._id}
              className="zzz-hero-portrait"
              src={getAgentPortraitUrl(agent)}
              alt={agent.name.en}
              onError={(e) => {
                const img = e.currentTarget;
                if (!img.dataset.fallback) {
                  img.dataset.fallback = '1';
                  img.src = agent.halfPortraitSrc || getAssetUrl('assets/avatar-default.webp');
                }
              }}
            />
          </div>
        ) : (
          <div className="zzz-hero-empty">
            {isSkipped ? (
              <svg
                width={compact ? 32 : 40}
                height={compact ? 32 : 40}
                viewBox="0 0 25 25"
                fill="none"
                style={{ color: '#6b6b6f' }}
              >
                <path
                  fill="currentColor"
                  d="M16.732 12.067a.517.517 0 0 1 0 .866L4.703 20.337C4.391 20.53 4 20.29 4 19.905V5.095c0-.384.39-.625.703-.433zM17.67 5c0-.276.21-.5.47-.5h2.391c.259 0 .469.224.469.5v15c0 .276-.21.5-.469.5h-2.392c-.259 0-.469-.224-.469-.5z"
                />
              </svg>
            ) : (
              <>
                <span className="zzz-hero-empty-num">{slotLabel || '—'}</span>
                {isActiveSlot && (
                  <span
                    style={{
                      fontSize: 10,
                      letterSpacing: '0.08em',
                      color: 'var(--active-green)',
                    }}
                  >
                    PICKING
                  </span>
                )}
              </>
            )}
          </div>
        )}

        <div className="zzz-hero-footer">
          <div className="zzz-hero-footer-inner">
            <span className="zzz-hero-name">
              {agent ? agent.name.en : isSkipped ? 'Skipped' : 'Open Slot'}
            </span>
            {agent && (
              <div className="zzz-hero-icons">
                {attrMeta && (
                  <img src={getAssetUrl(attrMeta.iconPath)} alt={attrMeta.label} />
                )}
                {specMeta && (
                  <img src={getAssetUrl(specMeta.iconPath)} alt={specMeta.label} />
                )}
              </div>
            )}
          </div>
        </div>

        {agent && !isPreview && <div className="zzz-hero-accent-bar" />}
      </div>
    </div>
  );
}
