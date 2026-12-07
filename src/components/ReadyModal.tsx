import { useState } from 'react';
import type { DraftState, PeerRole } from '../engine/types.ts';

interface ReadyModalProps {
  state: DraftState;
  myRole: PeerRole;
  isHostOrLocal: boolean;
  publicWebUrl: string;
  onToggleReady: (ready: boolean) => void;
  onHostStart: () => void;
  onCoinFlipSwap: () => void;
}

function buildUrl(base: string, roomCode: string, role?: 'spectator'): string {
  const url = new URL(base);
  url.searchParams.set('room', roomCode);
  if (role) {
    url.searchParams.set('role', role);
  } else {
    url.searchParams.delete('role');
  }
  return url.toString();
}

export function ReadyModal({
  state,
  myRole,
  isHostOrLocal,
  publicWebUrl,
  onToggleReady,
  onHostStart,
  onCoinFlipSwap,
}: ReadyModalProps) {
  const [copiedPlayer, setCopiedPlayer] = useState(false);
  const [copiedSpectator, setCopiedSpectator] = useState(false);

  const isDesktop = Boolean(window.zzzDesktop?.isDesktop);
  const webBase = !isDesktop
    ? `${window.location.origin}${window.location.pathname}`
    : publicWebUrl.trim();

  const hasWebLink = Boolean(webBase);
  const playerShareText = hasWebLink
    ? buildUrl(webBase, state.roomCode)
    : state.roomCode;
  const spectatorShareText = hasWebLink
    ? buildUrl(webBase, state.roomCode, 'spectator')
    : `ZZZ Drafter — Spectate Room: ${state.roomCode} (Choose "Join As: Spectator")`;

  const isPlayer = myRole === 'player0' || myRole === 'player1';
  const myReady = isPlayer ? state.players[myRole].ready : false;

  const copyText = async (text: string, which: 'player' | 'spectator') => {
    try {
      await navigator.clipboard.writeText(text);
      if (which === 'player') {
        setCopiedPlayer(true);
        window.setTimeout(() => setCopiedPlayer(false), 1800);
      } else {
        setCopiedSpectator(true);
        window.setTimeout(() => setCopiedSpectator(false), 1800);
      }
    } catch {
      // ignore
    }
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="modal-header-row" style={{ marginBottom: 0 }}>
          <h2 style={{ margin: 0, fontSize: 24 }}>Are you ready?</h2>
          <span
            style={{
              padding: '5px 14px',
              borderRadius: 999,
              background: '#181818',
              border: '1px solid var(--active-green)',
              color: 'var(--active-green)',
              fontFamily: 'var(--font-mono)',
              fontWeight: 700,
              letterSpacing: '0.1em',
            }}
          >
            {state.roomCode}
          </span>
        </div>

        <p style={{ margin: 0, fontSize: 13, color: 'var(--text-grey)', lineHeight: 1.5 }}>
          Format:{' '}
          <strong style={{ color: '#fff' }}>
            {state.teamCount === 1 ? '1 Team (3v3)' : '2 Teams (6v6)'} •{' '}
            {state.bansPerPhase} ban(s) per team/side
          </strong>
          <br />
          {state.timersEnabled
            ? 'The 30s turn timer will start automatically once both players click "I\'m ready".'
            : 'The draft will start once both players are ready (Timers disabled).'}
          {state.requireStandardPerTeam && (
            <>
              <br />
              <strong style={{ color: 'var(--active-green)' }}>
                Rule Active: 1 A-Rank or Standard S-Rank required per team.
              </strong>
            </>
          )}
        </p>

        {/* Share Room Code / Player Link */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              className="shiyu-pill-input"
              readOnly
              value={playerShareText}
              onClick={(e) => e.currentTarget.select()}
              style={{
                fontSize: hasWebLink ? 12 : 15,
                fontFamily: 'var(--font-mono)',
                letterSpacing: hasWebLink ? 'normal' : '0.14em',
              }}
            />
            <button
              type="button"
              className="shiyu-btn"
              onClick={() => copyText(playerShareText, 'player')}
              style={{ flexShrink: 0 }}
            >
              {copiedPlayer ? 'Copied!' : hasWebLink ? 'Copy Invite Link' : 'Copy Room Code'}
            </button>
          </div>

          <div style={{ display: 'flex', gap: 8 }}>
            <input
              className="shiyu-pill-input"
              readOnly
              value={spectatorShareText}
              onClick={(e) => e.currentTarget.select()}
              style={{
                fontSize: 12,
                fontFamily: 'var(--font-mono)',
                color: 'var(--text-grey)',
              }}
            />
            <button
              type="button"
              className="shiyu-btn"
              onClick={() => copyText(spectatorShareText, 'spectator')}
              style={{
                flexShrink: 0,
                borderColor: 'var(--active-pick)',
                color: 'var(--active-pick)',
              }}
            >
              {copiedSpectator
                ? 'Copied!'
                : hasWebLink
                  ? 'Copy Spectator Link'
                  : 'Copy Spectator Info'}
            </button>
          </div>
        </div>

        {/* P1 & P2 Status */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          {(['player0', 'player1'] as const).map((side) => {
            const p = state.players[side];
            return (
              <div
                key={side}
                style={{
                  padding: '12px 14px',
                  borderRadius: 16,
                  background: '#181818',
                  border: `2px solid ${p.ready ? 'var(--active-green)' : 'var(--divider)'}`,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <div style={{ fontSize: 12, color: 'var(--text-grey)' }}>
                  {side === 'player0' ? 'PLAYER 1' : 'PLAYER 2'}
                </div>
                <div style={{ fontSize: 17, textTransform: 'uppercase' }}>{p.name}</div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
                  <span
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: '50%',
                      background: p.connected ? 'var(--active-green)' : '#616161',
                    }}
                  />
                  <span style={{ color: p.connected ? '#ffffff' : 'var(--text-grey)' }}>
                    {p.connected ? (p.ready ? 'Ready' : 'Connected') : 'Waiting to join...'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          {isPlayer ? (
            <button
              type="button"
              className={`shiyu-btn ${myReady ? '' : 'shiyu-btn-primary'}`}
              style={{ flex: 1, height: 46 }}
              onClick={() => onToggleReady(!myReady)}
            >
              {myReady ? 'Cancel Ready' : "I'm ready"}
            </button>
          ) : (
            <div style={{ fontSize: 13, color: 'var(--text-grey)' }}>
              {myRole === 'judge' ? 'You are the Judge / Host.' : 'Spectating room...'}
            </div>
          )}

          {isHostOrLocal && (
            <>
              <button
                type="button"
                className="shiyu-btn"
                style={{ height: 46 }}
                title="Randomly flip a coin to decide who is Player 1 vs Player 2"
                onClick={onCoinFlipSwap}
              >
                Coin Flip
              </button>
              <button type="button" className="shiyu-btn" style={{ height: 46 }} onClick={onHostStart}>
                Force Start
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
