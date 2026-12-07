import { useState } from 'react';
import type { DraftStatus } from '../engine/types.ts';

interface JudgeControlsBarProps {
  status: DraftStatus;
  roomCode: string;
  canUndo: boolean;
  teamCount: 1 | 2;
  bansPerPhase: number;
  requireStandardPerTeam: boolean;
  canChangeStructure: boolean;
  canToggleStandardRule: boolean;
  onStart: () => void;
  onPause: () => void;
  onContinue: () => void;
  onUndo: () => void;
  onSwapPlayers: () => void;
  onSetRules: (patch: {
    teamCount?: 1 | 2;
    bansPerPhase?: number;
    requireStandardPerTeam?: boolean;
  }) => void;
  onReset: () => void;
}

export function JudgeControlsBar({
  status,
  roomCode,
  canUndo,
  teamCount,
  bansPerPhase,
  requireStandardPerTeam,
  canChangeStructure,
  canToggleStandardRule,
  onStart,
  onPause,
  onContinue,
  onUndo,
  onSwapPlayers,
  onSetRules,
  onReset,
}: JudgeControlsBarProps) {
  const [confirmReset, setConfirmReset] = useState(false);

  return (
    <>
      <div className="judge-bar" style={{ maxWidth: 1180 }}>
        <div className="judge-bar-group">
          {status === 'waiting' && (
            <button type="button" className="shiyu-btn shiyu-btn-primary" onClick={onStart}>
              Start
            </button>
          )}
          {status === 'active' && (
            <button type="button" className="shiyu-btn" onClick={onPause}>
              Pause
            </button>
          )}
          {status === 'paused' && (
            <button type="button" className="shiyu-btn shiyu-btn-primary" onClick={onContinue}>
              Continue
            </button>
          )}

          <button
            type="button"
            className="shiyu-btn"
            disabled={!canChangeStructure}
            onClick={() => onSetRules({ teamCount: teamCount === 2 ? 1 : 2 })}
            title={
              canChangeStructure
                ? 'Switch between 2 Teams (6v6) and 1 Team (3v3)'
                : 'Reset draft to change team count after actions begin'
            }
            style={{ fontSize: 12, padding: '7px 12px' }}
          >
            {teamCount === 1 ? '1 Team (3v3)' : '2 Teams (6v6)'}
          </button>

          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              padding: '3px 8px',
              borderRadius: 999,
              background: '#121212',
              border: '1px solid var(--border-grey-3e)',
              fontSize: 12,
              opacity: canChangeStructure ? 1 : 0.45,
            }}
            title={
              canChangeStructure
                ? 'Bans per team per side (0–4)'
                : 'Reset draft to change ban count after actions begin'
            }
          >
            <span style={{ color: 'var(--text-grey)', marginRight: 2 }}>Bans:</span>
            <button
              type="button"
              className="shiyu-btn"
              disabled={!canChangeStructure || bansPerPhase <= 0}
              onClick={() => onSetRules({ bansPerPhase: bansPerPhase - 1 })}
              style={{ padding: '2px 8px', fontSize: 12 }}
            >
              −
            </button>
            <strong style={{ minWidth: 16, textAlign: 'center', fontFamily: 'var(--font-mono)' }}>
              {bansPerPhase}
            </strong>
            <button
              type="button"
              className="shiyu-btn"
              disabled={!canChangeStructure || bansPerPhase >= 4}
              onClick={() => onSetRules({ bansPerPhase: bansPerPhase + 1 })}
              style={{ padding: '2px 8px', fontSize: 12 }}
            >
              +
            </button>
          </div>

          <button
            type="button"
            className={`shiyu-btn ${requireStandardPerTeam ? 'shiyu-btn-primary' : ''}`}
            disabled={!canToggleStandardRule}
            onClick={() => onSetRules({ requireStandardPerTeam: !requireStandardPerTeam })}
            title={
              canToggleStandardRule
                ? 'Toggle 1 A-Rank or Standard S-Rank per phase/team requirement'
                : 'Reset draft to change ruleset after picks have started'
            }
            style={{ fontSize: 12, padding: '7px 12px' }}
          >
            1 A/Std S: {requireStandardPerTeam ? 'ON' : 'OFF'}
          </button>
        </div>

        <div
          style={{
            padding: '6px 14px',
            borderRadius: 999,
            background: '#111111',
            border: '1px solid var(--divider)',
            fontFamily: 'var(--font-mono)',
            fontSize: 13,
            letterSpacing: '0.1em',
            color: 'var(--active-green)',
          }}
        >
          {roomCode}
        </div>

        <div className="judge-bar-group right">
          <button
            type="button"
            className="shiyu-btn"
            disabled={!canUndo}
            onClick={onUndo}
          >
            Undo
          </button>
          <button
            type="button"
            className="shiyu-btn"
            disabled={status === 'teams' || status === 'finished'}
            onClick={onSwapPlayers}
          >
            Swap players
          </button>
          <button
            type="button"
            className="shiyu-btn shiyu-btn-danger"
            onClick={() => setConfirmReset(true)}
          >
            Reset
          </button>
        </div>
      </div>

      {confirmReset && (
        <div className="modal-backdrop" onClick={() => setConfirmReset(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 420 }}>
            <div className="modal-header-row">
              <div className="modal-title-group">
                <button
                  type="button"
                  className="modal-close-circle"
                  onClick={() => setConfirmReset(false)}
                  aria-label="Close"
                >
                  ×
                </button>
                <h3 style={{ margin: 0, fontSize: 20 }}>Reset Draft?</h3>
              </div>
            </div>
            <p style={{ margin: '0 0 20px', color: 'var(--text-grey)', fontSize: 14 }}>
              This will clear all bans, picks, and timers and return the room to the ready check.
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button type="button" className="shiyu-btn" onClick={() => setConfirmReset(false)}>
                Cancel
              </button>
              <button
                type="button"
                className="shiyu-btn shiyu-btn-danger"
                onClick={() => {
                  setConfirmReset(false);
                  onReset();
                }}
              >
                Confirm Reset
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
