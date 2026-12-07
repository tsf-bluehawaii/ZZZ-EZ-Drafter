import type { ReactNode } from 'react';

export type ShellTab = 'lobby' | 'rules' | 'local';

interface AppShellProps {
  activeTab: ShellTab;
  onSelectTab: (tab: ShellTab) => void;
  muted: boolean;
  onToggleMute: () => void;
  agentCount: number;
  children: ReactNode;
}

export function AppShell({
  activeTab,
  onSelectTab,
  muted,
  onToggleMute,
  agentCount,
  children,
}: AppShellProps) {
  const isDesktop = Boolean(window.zzzDesktop?.isDesktop);

  return (
    <div className={`shiyu-shell ${isDesktop ? 'is-desktop' : ''}`}>
      <header className="shiyu-topbar">
        <div className="shiyu-brand no-drag" onClick={() => onSelectTab('lobby')}>
          <span className="shiyu-brand-title">ZZZ DRAFTER</span>
          <span className="shiyu-brand-beta">P2P</span>
        </div>

        <div className="shiyu-topbar-right">
          <button
            type="button"
            className="shiyu-icon-btn"
            title={muted ? 'Unmute sound alerts' : 'Mute sound alerts'}
            onClick={onToggleMute}
          >
            {muted ? (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                <path d="M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63m2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71M4.27 3 3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9zM12 4 9.91 6.09 12 8.18z" />
              </svg>
            ) : (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                <path d="M3 9v6h4l5 5V4L7 9zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02M14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77" />
              </svg>
            )}
          </button>
        </div>
      </header>

      <div className="shiyu-shell-body">
        <aside className="shiyu-sidebar">
          <div>
            <div className="shiyu-sidebar-handle" aria-hidden="true">
              <div className="shiyu-sidebar-handle-triangle" />
            </div>

            <nav className="shiyu-nav-list">
              <button
                type="button"
                className={`shiyu-nav-pill ${activeTab === 'lobby' ? 'active' : ''}`}
                onClick={() => onSelectTab('lobby')}
              >
                Drafts
              </button>
              <button
                type="button"
                className={`shiyu-nav-pill ${activeTab === 'rules' ? 'active' : ''}`}
                onClick={() => onSelectTab('rules')}
              >
                Draft Rules
              </button>
              <button
                type="button"
                className={`shiyu-nav-pill outlined-accent ${activeTab === 'local' ? 'active' : ''}`}
                onClick={() => onSelectTab('local')}
              >
                Local Practice
              </button>
            </nav>
          </div>

          <div className="shiyu-sidebar-footer">
            <div>ZZZ Drafter • P2P</div>
            <div style={{ marginTop: 4, color: '#7a7a7a' }}>
              {agentCount} Agents • Agents Only
            </div>
          </div>
        </aside>

        <main className="shiyu-main-panel">{children}</main>
      </div>
    </div>
  );
}
