import { useMemo, useState } from 'react';
import { getAgentAvatarUrl, getAssetUrl } from '../data/agents.ts';
import {
  ATTRIBUTE_BY_ID,
  ATTRIBUTES,
  isQualifyingStandardOrARank,
  SPECIALTIES,
  type PlayerSide,
} from '../data/constants.ts';
import type { AgentRecord, DraftSlot } from '../engine/types.ts';

interface AgentPoolProps {
  agents: AgentRecord[];
  slots: DraftSlot[];
  selectedAgentId: string | null;
  canSelect: boolean;
  requireStandardPerTeam: boolean;
  mustPickQualifyingNow: boolean;
  activePhase: 1 | 2 | null;
  onSelectAgent: (agentId: string | null) => void;
}

export function AgentPool({
  agents,
  slots,
  selectedAgentId,
  canSelect,
  requireStandardPerTeam,
  mustPickQualifyingNow,
  activePhase,
  onSelectAgent,
}: AgentPoolProps) {
  const [rarityFilter, setRarityFilter] = useState<number | null>(null);
  const [attributeFilter, setAttributeFilter] = useState<number | null>(null);
  const [onlyQualifyingFilter, setOnlyQualifyingFilter] = useState(false);
  const [search, setSearch] = useState('');

  const usedMap = useMemo(() => {
    const map = new Map<string, { type: 'ban' | 'pick'; actor: PlayerSide }>();
    for (const s of slots) {
      if (typeof s.agentId === 'string') {
        map.set(s.agentId, { type: s.type, actor: s.actor });
      }
    }
    return map;
  }, [slots]);

  const filteredAgents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return agents.filter((a) => {
      if (rarityFilter !== null && a.rarity !== rarityFilter) return false;
      if (attributeFilter !== null && a.attribute !== attributeFilter) return false;
      if (onlyQualifyingFilter && !isQualifyingStandardOrARank(a)) return false;
      if (q && !a.name.en.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [agents, rarityFilter, attributeFilter, onlyQualifyingFilter, search]);

  const hasFilters =
    rarityFilter !== null ||
    attributeFilter !== null ||
    onlyQualifyingFilter ||
    search.trim().length > 0;

  return (
    <div className="agent-pool-wrapper">
      {mustPickQualifyingNow && (
        <div
          style={{
            padding: '10px 16px',
            borderRadius: 16,
            background: 'rgba(195, 255, 0, 0.14)',
            border: '1px solid var(--active-green)',
            color: '#eaffad',
            fontSize: 13,
            textAlign: 'center',
          }}
        >
          <strong>Phase {activePhase ?? ''} A-Rank / Standard S-Rank Required</strong> (0/1 in Phase {activePhase ?? ''}) — your final pick of this phase must be an A-Rank or Standard S-Rank.
        </div>
      )}

      <div className="agent-pool-filters-pill">
        <div className="filter-flat-group">
          <span style={{ fontSize: 13, color: '#e6e6e6', marginRight: 6 }}>Filters</span>

          <button
            type="button"
            className={`filter-flat-btn ${rarityFilter === 4 ? 'active' : ''}`}
            title="Filter S-Rank"
            onClick={() => setRarityFilter((v) => (v === 4 ? null : 4))}
          >
            <img src={getAssetUrl('assets/s-rank.webp')} alt="S-Rank" />
          </button>
          <button
            type="button"
            className={`filter-flat-btn ${rarityFilter === 3 ? 'active' : ''}`}
            title="Filter A-Rank"
            onClick={() => setRarityFilter((v) => (v === 3 ? null : 3))}
          >
            <img src={getAssetUrl('assets/a-rank.webp')} alt="A-Rank" />
          </button>

          {requireStandardPerTeam && (
            <button
              type="button"
              className={`shiyu-btn ${onlyQualifyingFilter ? 'shiyu-btn-primary' : ''}`}
              style={{ padding: '4px 10px', fontSize: 11 }}
              title="Filter A-Rank + Standard S-Rank (Lycaon, Rina, Koleda, Soldier 11, Caesar, Zhu Yuan, Nekomata, Yanagi, Grace)"
              onClick={() => setOnlyQualifyingFilter((v) => !v)}
            >
              A / Std S
            </button>
          )}

          <div style={{ width: 1, height: 18, background: 'var(--divider)', margin: '0 4px' }} />

          {ATTRIBUTES.map((attr) => (
            <button
              key={attr.id}
              type="button"
              className={`filter-flat-btn ${attributeFilter === attr.id ? 'active' : ''}`}
              title={attr.label}
              onClick={() => setAttributeFilter((v) => (v === attr.id ? null : attr.id))}
            >
              <img src={getAssetUrl(attr.iconPath)} alt={attr.label} />
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <input
            className="shiyu-pill-input"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search agent..."
            style={{ width: 190, padding: '6px 14px', fontSize: 12 }}
          />
          {hasFilters && (
            <button
              type="button"
              className="shiyu-btn"
              style={{ padding: '6px 12px', fontSize: 12 }}
              onClick={() => {
                setRarityFilter(null);
                setAttributeFilter(null);
                setOnlyQualifyingFilter(false);
                setSearch('');
              }}
            >
              Clear
            </button>
          )}
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {SPECIALTIES.map((spec) => {
          const group = filteredAgents.filter((a) => a.specialty === spec.id);
          if (group.length === 0) return null;

          return (
            <div key={spec.id} className="specialty-row">
              <div className="specialty-row-header">
                <img src={getAssetUrl(spec.iconPath)} alt={spec.label} />
                <span style={{ fontSize: 14, color: 'var(--text-grey)', letterSpacing: '0.04em' }}>
                  {spec.label.toUpperCase()}
                </span>
              </div>

              <div className="specialty-cards-grid">
                {group.map((agent) => {
                  const usedInfo = usedMap.get(agent._id);
                  const isSelected = selectedAgentId === agent._id;
                  const attrMeta = ATTRIBUTE_BY_ID[agent.attribute];
                  const isQualifying = isQualifyingStandardOrARank(agent);
                  const blockedByRule = mustPickQualifyingNow && !isQualifying;
                  const disabled = Boolean(usedInfo) || !canSelect || blockedByRule;

                  return (
                    <div key={agent._id} className="agent-card-wrap">
                      <button
                        type="button"
                        className={[
                          'agent-card-btn',
                          isSelected ? 'selected' : '',
                          usedInfo || blockedByRule ? 'used' : '',
                        ]
                          .filter(Boolean)
                          .join(' ')}
                        disabled={disabled}
                        title={
                          blockedByRule
                            ? `${agent.name.en} (Locked — A-Rank or Standard S-Rank required for remaining pick)`
                            : agent.name.en
                        }
                        onClick={() => onSelectAgent(isSelected ? null : agent._id)}
                      >
                        <img
                          className="agent-card-avatar"
                          src={getAgentAvatarUrl(agent)}
                          alt={agent.name.en}
                          loading="lazy"
                          onError={(e) => {
                            const img = e.currentTarget;
                            if (!img.dataset.fallback) {
                              img.dataset.fallback = '1';
                              img.src = agent.avatarSrc || getAssetUrl('assets/avatar-default.webp');
                            }
                          }}
                        />
                        <div className="agent-card-inset" />

                        <div className="agent-card-icons">
                          {attrMeta && (
                            <img src={getAssetUrl(attrMeta.iconPath)} alt={attrMeta.label} />
                          )}
                        </div>

                        {requireStandardPerTeam && isQualifying && !usedInfo && (
                          <span
                            className="agent-card-used-tag"
                            style={{
                              color: '#0b0b0b',
                              background: 'rgba(195, 255, 0, 0.92)',
                              fontSize: 9,
                            }}
                          >
                            {agent.rarity === 3 ? 'A' : 'STD'}
                          </span>
                        )}

                        {usedInfo && (
                          <span
                            className="agent-card-used-tag"
                            style={{
                              color:
                                usedInfo.type === 'ban'
                                  ? 'var(--ban-red)'
                                  : usedInfo.actor === 'player0'
                                    ? 'var(--active-green)'
                                    : 'var(--active-pick)',
                            }}
                          >
                            {usedInfo.type === 'ban'
                              ? 'BAN'
                              : usedInfo.actor === 'player0'
                                ? 'P1'
                                : 'P2'}
                          </span>
                        )}
                      </button>
                      <div className={`agent-card-caption ${usedInfo || blockedByRule ? 'used' : ''}`}>
                        {agent.name.en}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}

        {filteredAgents.length === 0 && (
          <div style={{ textAlign: 'center', padding: 28, color: 'var(--text-grey)' }}>
            No agents match the active filters.
          </div>
        )}
      </div>
    </div>
  );
}
