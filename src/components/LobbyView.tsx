import { useState } from 'react';
import { getAllAgents } from '../data/agents.ts';
import type { PeerRole } from '../engine/types.ts';
import { generateRoomCode, sanitizeRoomCode, type PeerServerConfig } from '../p2p/peerManager.ts';
import {
  applyAgentUpdates,
  checkForAgentUpdates,
  type UpdateCheckSummary,
} from '../utils/agentUpdater.ts';

export interface HostLaunchParams {
  roomCode: string;
  hostRole: PeerRole;
  hostName: string;
  p1Name: string;
  p2Name: string;
  timersEnabled: boolean;
  includeUnreleased: boolean;
  teamCount: 1 | 2;
  bansPerPhase: number;
  requireStandardPerTeam: boolean;
  serverConfig?: PeerServerConfig;
}

export interface JoinLaunchParams {
  roomCode: string;
  role: PeerRole;
  name: string;
  serverConfig?: PeerServerConfig;
}

export interface LocalLaunchParams {
  timersEnabled: boolean;
  includeUnreleased: boolean;
  teamCount: 1 | 2;
  bansPerPhase: number;
  requireStandardPerTeam: boolean;
}

interface LobbyViewProps {
  initialJoinCode: string;
  initialJoinRole: PeerRole;
  publicWebUrl: string;
  timersEnabled: boolean;
  includeUnreleased: boolean;
  teamCount: 1 | 2;
  bansPerPhase: number;
  requireStandardPerTeam: boolean;
  onChangeTimersEnabled: (v: boolean) => void;
  onChangeIncludeUnreleased: (v: boolean) => void;
  onChangeTeamCount: (v: 1 | 2) => void;
  onChangeBansPerPhase: (v: number) => void;
  onChangeRequireStandardPerTeam: (v: boolean) => void;
  onChangePublicWebUrl: (url: string) => void;
  onHostRoom: (params: HostLaunchParams) => void;
  onJoinRoom: (params: JoinLaunchParams) => void;
  onStartLocal: (params: LocalLaunchParams) => void;
}

export function LobbyView({
  initialJoinCode,
  initialJoinRole,
  publicWebUrl,
  timersEnabled,
  includeUnreleased,
  teamCount,
  bansPerPhase,
  requireStandardPerTeam,
  onChangeTimersEnabled,
  onChangeIncludeUnreleased,
  onChangeTeamCount,
  onChangeBansPerPhase,
  onChangeRequireStandardPerTeam,
  onChangePublicWebUrl,
  onHostRoom,
  onJoinRoom,
  onStartLocal,
}: LobbyViewProps) {
  const [hostRoomCode, setHostRoomCode] = useState(() => generateRoomCode());
  const [hostName, setHostName] = useState('Host');
  const [hostRole, setHostRole] = useState<PeerRole>('player0');
  const [p1Name, setP1Name] = useState('Player 1');
  const [p2Name, setP2Name] = useState('Player 2');

  const [joinRoomCode, setJoinRoomCode] = useState(sanitizeRoomCode(initialJoinCode));
  const [joinName, setJoinName] = useState(
    initialJoinRole === 'spectator' ? 'Spectator' : 'Player 2'
  );
  const [joinRole, setJoinRole] = useState<PeerRole>(initialJoinRole);

  // Agent Roster Updater state
  const [checkingUpdates, setCheckingUpdates] = useState(false);
  const [applyingUpdates, setApplyingUpdates] = useState(false);
  const [updateCheck, setUpdateCheck] = useState<UpdateCheckSummary | null>(null);
  const [updateMessage, setUpdateMessage] = useState<string | null>(null);

  // Optional custom PeerJS signaling server & Web URL
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [customHost, setCustomHost] = useState('');
  const [customPort, setCustomPort] = useState('443');
  const [customPath, setCustomPath] = useState('/');
  const [customSecure, setCustomSecure] = useState(true);

  const totalAgents = getAllAgents(true).length;
  const releasedAgents = getAllAgents(false).length;
  const isDesktop = Boolean(window.zzzDesktop?.isDesktop);

  const buildServerConfig = (): PeerServerConfig | undefined => {
    const trimmed = customHost.trim();
    if (!trimmed) return undefined;
    return {
      host: trimmed,
      port: Number(customPort) || 443,
      path: customPath.trim() || '/',
      secure: customSecure,
    };
  };

  const handleHostSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const code = sanitizeRoomCode(hostRoomCode) || generateRoomCode();
    onHostRoom({
      roomCode: code,
      hostRole,
      hostName: hostName.trim() || 'Host',
      p1Name: hostRole === 'player0' ? hostName.trim() || 'Player 1' : p1Name.trim() || 'Player 1',
      p2Name: hostRole === 'player1' ? hostName.trim() || 'Player 2' : p2Name.trim() || 'Player 2',
      timersEnabled,
      includeUnreleased,
      teamCount,
      bansPerPhase,
      requireStandardPerTeam,
      serverConfig: buildServerConfig(),
    });
  };

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const code = sanitizeRoomCode(joinRoomCode);
    if (!code) return;
    onJoinRoom({
      roomCode: code,
      role: joinRole,
      name:
        joinName.trim() ||
        (joinRole === 'player0'
          ? 'Player 1'
          : joinRole === 'player1'
            ? 'Player 2'
            : 'Spectator'),
      serverConfig: buildServerConfig(),
    });
  };

  const handleCheckUpdates = async () => {
    setCheckingUpdates(true);
    setUpdateMessage(null);
    const res = await checkForAgentUpdates();
    setUpdateCheck(res);
    setCheckingUpdates(false);
    if (!res.ok) {
      setUpdateMessage(res.error || 'Failed to check for updates.');
    } else if (res.upToDate) {
      setUpdateMessage(`Up to date — all ${res.totalRemote} agents & icons are installed.`);
    } else {
      const names = res.newAgents.map((a) => a.name.en).slice(0, 6).join(', ');
      const suffix = res.newAgents.length > 6 ? ` +${res.newAgents.length - 6} more` : '';
      setUpdateMessage(
        res.newAgents.length > 0
          ? `${res.newAgents.length} new agent(s) available: ${names}${suffix}.`
          : `${res.missingIconsCount} missing agent icon(s)/portrait(s) found.`
      );
    }
  };

  const handleApplyUpdates = async () => {
    setApplyingUpdates(true);
    const res = await applyAgentUpdates();
    setApplyingUpdates(false);
    if (!res.ok) {
      setUpdateMessage(res.error || 'Failed to download updates.');
      return;
    }
    setUpdateCheck({
      ok: true,
      upToDate: true,
      totalRemote: res.totalAgents,
      newAgents: [],
      missingIconsCount: 0,
    });
    setUpdateMessage(
      `Updated! Roster now has ${res.totalAgents} agents (${res.downloadedFiles} new icon/portrait files saved).`
    );
  };

  return (
    <div style={{ maxWidth: 1060, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 28, letterSpacing: '0.02em' }}>ZZZ Drafter</h1>
          <p style={{ margin: '6px 0 0', color: 'var(--text-grey)', fontSize: 14 }}>
            Create a private room with a room code and share it with friends — peer-to-peer over WebRTC, no account or login required.
          </p>
        </div>

        {/* Agent Roster & Icon Update Checker */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            flexWrap: 'wrap',
            background: '#161616',
            border: '1px solid var(--divider)',
            borderRadius: 999,
            padding: '6px 10px 6px 16px',
          }}
        >
          <span style={{ fontSize: 12, color: 'var(--text-grey)' }}>
            Roster: <strong style={{ color: '#fff' }}>{releasedAgents}</strong> released ({totalAgents} total)
          </span>
          <button
            type="button"
            className="shiyu-btn"
            style={{ padding: '6px 14px', fontSize: 12 }}
            disabled={checkingUpdates || applyingUpdates}
            onClick={handleCheckUpdates}
          >
            {checkingUpdates ? 'Checking...' : 'Check Icon Updates'}
          </button>
          {updateCheck?.ok && !updateCheck.upToDate && (
            <button
              type="button"
              className="shiyu-btn shiyu-btn-primary"
              style={{ padding: '6px 14px', fontSize: 12 }}
              disabled={applyingUpdates}
              onClick={handleApplyUpdates}
            >
              {applyingUpdates
                ? 'Downloading...'
                : `Update (${updateCheck.newAgents.length || updateCheck.missingIconsCount})`}
            </button>
          )}
        </div>
      </div>

      {updateMessage && (
        <div
          style={{
            padding: '10px 16px',
            borderRadius: 16,
            background: updateCheck?.ok === false ? 'rgba(60, 18, 18, 0.85)' : 'rgba(26, 36, 16, 0.85)',
            border: `1px solid ${updateCheck?.ok === false ? 'var(--ban-red)' : 'var(--active-green)'}`,
            fontSize: 13,
            color: updateCheck?.ok === false ? '#ffd6d6' : '#eaffad',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <span>{updateMessage}</span>
          <button
            type="button"
            className="shiyu-btn"
            style={{ padding: '4px 10px', fontSize: 11 }}
            onClick={() => setUpdateMessage(null)}
          >
            Dismiss
          </button>
        </div>
      )}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))',
          gap: 20,
        }}
      >
        {/* Host Card */}
        <form className="shiyu-card" onSubmit={handleHostSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
            <h2 style={{ margin: 0, fontSize: 20, color: 'var(--active-green)' }}>Create Draft (Host)</h2>
            <span style={{ fontSize: 12, color: 'var(--text-grey)', padding: '3px 10px', borderRadius: 999, border: '1px solid var(--divider)' }}>
              {teamCount === 1 ? '3v3' : '6v6'} • {bansPerPhase * teamCount * 2} Bans
            </span>
          </div>

          <div className="shiyu-setting-row">
            <span className="shiyu-setting-label">Room Code</span>
            <div className="shiyu-setting-control" style={{ display: 'flex', gap: 6 }}>
              <input
                className="shiyu-pill-input"
                value={hostRoomCode}
                onChange={(e) => setHostRoomCode(sanitizeRoomCode(e.target.value))}
                placeholder="CODE"
                maxLength={12}
                style={{ fontFamily: 'var(--font-mono)', letterSpacing: '0.12em', fontWeight: 700 }}
              />
              <button
                type="button"
                className="shiyu-btn"
                onClick={() => setHostRoomCode(generateRoomCode())}
                style={{ padding: '6px 12px', fontSize: 12, flexShrink: 0 }}
              >
                New
              </button>
            </div>
          </div>

          <div className="shiyu-setting-row">
            <span className="shiyu-setting-label">Display Name</span>
            <div className="shiyu-setting-control">
              <input
                className="shiyu-pill-input"
                value={hostName}
                onChange={(e) => setHostName(e.target.value)}
                maxLength={24}
                placeholder="Host name"
              />
            </div>
          </div>

          <div className="shiyu-setting-row">
            <span className="shiyu-setting-label">Your Seat</span>
            <div className="shiyu-setting-control">
              <select
                className="shiyu-pill-input"
                value={hostRole}
                onChange={(e) => setHostRole(e.target.value as PeerRole)}
              >
                <option value="player0">Player 1</option>
                <option value="player1">Player 2</option>
                <option value="judge">Judge / Organizer</option>
              </select>
            </div>
          </div>

          {hostRole === 'judge' && (
            <>
              <div className="shiyu-setting-row">
                <span className="shiyu-setting-label">Player 1 Label</span>
                <div className="shiyu-setting-control">
                  <input
                    className="shiyu-pill-input"
                    value={p1Name}
                    onChange={(e) => setP1Name(e.target.value)}
                    maxLength={24}
                  />
                </div>
              </div>
              <div className="shiyu-setting-row">
                <span className="shiyu-setting-label">Player 2 Label</span>
                <div className="shiyu-setting-control">
                  <input
                    className="shiyu-pill-input"
                    value={p2Name}
                    onChange={(e) => setP2Name(e.target.value)}
                    maxLength={24}
                  />
                </div>
              </div>
            </>
          )}

          <div className="shiyu-setting-row">
            <span className="shiyu-setting-label">Team Mode</span>
            <div className="shiyu-setting-control">
              <select
                className="shiyu-pill-input"
                value={teamCount}
                onChange={(e) => onChangeTeamCount(Number(e.target.value) === 1 ? 1 : 2)}
              >
                <option value={2}>2 Teams (6v6 — 2 Phases)</option>
                <option value={1}>1 Team (3v3 — Single Phase)</option>
              </select>
            </div>
          </div>

          <div className="shiyu-setting-row">
            <span className="shiyu-setting-label">Bans per Team / Side</span>
            <div className="shiyu-setting-control">
              <select
                className="shiyu-pill-input"
                value={bansPerPhase}
                onChange={(e) => onChangeBansPerPhase(Number(e.target.value))}
              >
                <option value={0}>0 Bans ({0} total)</option>
                <option value={1}>1 Ban per team/side ({1 * teamCount * 2} total)</option>
                <option value={2}>2 Bans per team/side ({2 * teamCount * 2} total)</option>
                <option value={3}>3 Bans per team/side ({3 * teamCount * 2} total)</option>
                <option value={4}>4 Bans per team/side ({4 * teamCount * 2} total)</option>
              </select>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: '6px 6px 2px' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={requireStandardPerTeam}
                onChange={(e) => onChangeRequireStandardPerTeam(e.target.checked)}
                style={{ accentColor: 'var(--active-green)', width: 16, height: 16 }}
              />
              <span>
                Require <strong>1 A-Rank or Standard S-Rank</strong> per team
                <span style={{ display: 'block', fontSize: 11, color: 'var(--text-grey)' }}>
                  Standard S: Lycaon, Rina, Koleda, Soldier 11, Caesar, Zhu Yuan, Nekomata, Yanagi, Grace
                </span>
              </span>
            </label>

            <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={timersEnabled}
                onChange={(e) => onChangeTimersEnabled(e.target.checked)}
                style={{ accentColor: 'var(--active-green)', width: 16, height: 16 }}
              />
              <span>Enable Draft Timers (30s turn + 180s reserve bank)</span>
            </label>

            <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={includeUnreleased}
                onChange={(e) => onChangeIncludeUnreleased(e.target.checked)}
                style={{ accentColor: 'var(--active-green)', width: 16, height: 16 }}
              />
              <span>Include unreleased agents in pool</span>
            </label>
          </div>

          <button type="submit" className="shiyu-btn shiyu-btn-primary" style={{ marginTop: 'auto', height: 46 }}>
            Create Room
          </button>
        </form>

        {/* Join Card */}
        <form className="shiyu-card" onSubmit={handleJoinSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
            <h2 style={{ margin: 0, fontSize: 20 }}>Join Draft (Peer)</h2>
            <span style={{ fontSize: 12, color: 'var(--text-grey)', padding: '3px 10px', borderRadius: 999, border: '1px solid var(--divider)' }}>
              Player or Spectator
            </span>
          </div>

          <div className="shiyu-setting-row">
            <span className="shiyu-setting-label">Room Code</span>
            <div className="shiyu-setting-control">
              <input
                className="shiyu-pill-input"
                value={joinRoomCode}
                onChange={(e) => setJoinRoomCode(sanitizeRoomCode(e.target.value))}
                placeholder="e.g. K7M9P2"
                maxLength={12}
                required
                style={{ fontFamily: 'var(--font-mono)', letterSpacing: '0.12em', fontWeight: 700 }}
              />
            </div>
          </div>

          <div className="shiyu-setting-row">
            <span className="shiyu-setting-label">Display Name</span>
            <div className="shiyu-setting-control">
              <input
                className="shiyu-pill-input"
                value={joinName}
                onChange={(e) => setJoinName(e.target.value)}
                maxLength={24}
                placeholder="Your name"
              />
            </div>
          </div>

          <div className="shiyu-setting-row">
            <span className="shiyu-setting-label">Join As</span>
            <div className="shiyu-setting-control">
              <select
                className="shiyu-pill-input"
                value={joinRole}
                onChange={(e) => setJoinRole(e.target.value as PeerRole)}
              >
                <option value="player1">Player 2</option>
                <option value="player0">Player 1</option>
                <option value="spectator">Spectator (View Only)</option>
              </select>
            </div>
          </div>

          <p style={{ margin: '6px 4px 0', fontSize: 12, color: 'var(--text-grey)', lineHeight: 1.5 }}>
            Desktop `.exe` hosts and Web browser guests can join the exact same room code. If a player seat is already taken, you will automatically join as a Spectator.
          </p>

          <button
            type="submit"
            className="shiyu-btn"
            disabled={!sanitizeRoomCode(joinRoomCode)}
            style={{
              marginTop: 'auto',
              height: 46,
              borderColor: 'var(--active-pick)',
              color: 'var(--active-pick)',
            }}
          >
            {joinRole === 'spectator' ? 'Spectate Room' : 'Join Room'}
          </button>
        </form>
      </div>

      {/* Quick Local Practice + Shareable Web URL / Advanced P2P */}
      <div className="shiyu-card" style={{ padding: '16px 24px', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <div style={{ fontSize: 15 }}>Offline / Single-Screen Event Mode</div>
            <div style={{ fontSize: 12, color: 'var(--text-grey)' }}>
              Test the draft flow or run pass-and-play locally with your active ruleset options.
            </div>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <button
              type="button"
              className="shiyu-btn"
              onClick={() =>
                onStartLocal({
                  timersEnabled,
                  includeUnreleased,
                  teamCount,
                  bansPerPhase,
                  requireStandardPerTeam,
                })
              }
            >
              Launch Local Draft
            </button>
            <button
              type="button"
              className="shiyu-btn"
              onClick={() => setShowAdvanced((v) => !v)}
              style={{ fontSize: 12, color: 'var(--text-grey)' }}
            >
              {showAdvanced ? 'Hide Settings' : 'Link & P2P Settings'}
            </button>
          </div>
        </div>

        {showAdvanced && (
          <div
            style={{
              borderTop: '1px solid var(--divider)',
              paddingTop: 14,
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
              gap: 12,
            }}
          >
            {isDesktop && (
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, gridColumn: '1 / -1' }}>
                <span style={{ color: 'var(--text-grey)' }}>
                  Companion Web App URL (optional — lets the .exe generate clickable browser Spectator/Invite links)
                </span>
                <input
                  className="shiyu-input"
                  value={publicWebUrl}
                  onChange={(e) => onChangePublicWebUrl(e.target.value)}
                  placeholder="https://your-name.github.io/zzz-drafter/"
                />
              </label>
            )}
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
              <span style={{ color: 'var(--text-grey)' }}>Custom PeerServer Host (optional)</span>
              <input
                className="shiyu-input"
                value={customHost}
                onChange={(e) => setCustomHost(e.target.value)}
                placeholder="Default: 0.peerjs.com"
              />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
              <span style={{ color: 'var(--text-grey)' }}>Port</span>
              <input
                className="shiyu-input"
                value={customPort}
                onChange={(e) => setCustomPort(e.target.value)}
                placeholder="443"
              />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
              <span style={{ color: 'var(--text-grey)' }}>Path</span>
              <input
                className="shiyu-input"
                value={customPath}
                onChange={(e) => setCustomPath(e.target.value)}
                placeholder="/"
              />
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, marginTop: 18 }}>
              <input
                type="checkbox"
                checked={customSecure}
                onChange={(e) => setCustomSecure(e.target.checked)}
                style={{ accentColor: 'var(--active-green)' }}
              />
              <span>Use TLS / WSS</span>
            </label>
          </div>
        )}
      </div>
    </div>
  );
}
