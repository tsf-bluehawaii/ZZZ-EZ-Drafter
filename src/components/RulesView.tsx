import { DRAFT_FLOW } from '../data/constants.ts';

export function RulesView() {
  const p1Slots = DRAFT_FLOW.filter((s) => s.actor === 'player0');
  const p2Slots = DRAFT_FLOW.filter((s) => s.actor === 'player1');

  return (
    <div style={{ maxWidth: 1060, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 22 }}>
      <div>
        <h1 style={{ margin: 0, fontSize: 28 }}>ZZZ Drafter Rules</h1>
        <p style={{ margin: '6px 0 0', color: 'var(--text-grey)', fontSize: 14 }}>
          Supports both <strong>2 Teams (6v6)</strong> and <strong>1 Team (3v3)</strong> drafting with customizable bans per team/side (default: 1 ban per team per side) and optional A-Rank / Standard S-Rank team balance rules.
        </p>
      </div>

      {/* Visual slot preview */}
      <div className="shiyu-card" style={{ display: 'flex', flexDirection: 'column', gap: 18, alignItems: 'center' }}>
        <div className="phase-pills-row" style={{ maxWidth: 880 }}>
          <div className="phase-pills-side">
            {p1Slots.map((s) => (
              <div key={s.step} className={`phase-pill filled ${s.type}`} title={`Step ${s.step}: P1 ${s.type.toUpperCase()}`} />
            ))}
          </div>
          <div style={{ textAlign: 'center', fontSize: 12, color: 'var(--text-grey)' }}>ORDER</div>
          <div className="phase-pills-side reversed">
            {p2Slots.map((s) => (
              <div key={s.step} className={`phase-pill filled ${s.type}`} title={`Step ${s.step}: P2 ${s.type.toUpperCase()}`} />
            ))}
          </div>
        </div>

        <div className="draft-slots-grid" style={{ maxWidth: 960 }}>
          <div className="draft-slots-wrap">
            {p1Slots.map((s) => (
              <div key={s.step} className={`draft-slot ${s.type}`}>
                <div className="draft-slot-inner">
                  <p className="draft-slot-number">{s.step}</p>
                </div>
              </div>
            ))}
          </div>

          <div style={{ textAlign: 'center', fontSize: 18, letterSpacing: '0.08em' }}>PICKS</div>

          <div className="draft-slots-wrap reversed">
            {p2Slots.map((s) => (
              <div key={s.step} className={`draft-slot ${s.type}`}>
                <div className="draft-slot-inner">
                  <p className="draft-slot-number">{s.step}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Phase 1 & Phase 2 Sequence Breakdown */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 18 }}>
        <div className="shiyu-card">
          <h3 style={{ margin: '0 0 12px', color: 'var(--active-green)' }}>Phase 1 (Steps 1–8)</h3>
          <ol style={{ margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 8, fontSize: 14 }}>
            {DRAFT_FLOW.filter((s) => s.phase === 1).map((s) => (
              <li key={s.step} style={{ color: s.type === 'ban' ? 'var(--ban-red)' : 'var(--active-pick)' }}>
                <strong>{s.actor === 'player0' ? 'Player 1' : 'Player 2'}</strong> — {s.type.toUpperCase()}
              </li>
            ))}
          </ol>
        </div>

        <div className="shiyu-card">
          <h3 style={{ margin: '0 0 12px', color: 'var(--active-green)' }}>Phase 2 — Swapped Pick Order (Steps 9–16)</h3>
          <ol start={9} style={{ margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 8, fontSize: 14 }}>
            {DRAFT_FLOW.filter((s) => s.phase === 2).map((s) => (
              <li key={s.step} style={{ color: s.type === 'ban' ? 'var(--ban-red)' : 'var(--active-pick)' }}>
                <strong>{s.actor === 'player0' ? 'Player 1' : 'Player 2'}</strong> — {s.type.toUpperCase()}
              </li>
            ))}
          </ol>
        </div>
      </div>

      <div className="shiyu-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h3 style={{ margin: 0, color: 'var(--active-pick)' }}>Optional Ruleset: 1 A-Rank or Standard S-Rank per Team</h3>
        <p style={{ margin: 0, fontSize: 13, color: 'var(--text-grey)', lineHeight: 1.6 }}>
          When enabled in room creation, each player must draft at least <strong>1 qualifying agent in Phase 1</strong> (first 3 picks) and at least <strong>1 qualifying agent in Phase 2</strong> (last 3 picks) for a minimum of <strong>2/6 total</strong>, and place at least 1 in both <strong>01 TEAM</strong> and <strong>02 TEAM</strong>:
          <br />
          <strong style={{ color: '#fff' }}>Lycaon, Rina, Koleda, Soldier 11, Caesar, Zhu Yuan, Nekomata, Yanagi, Grace</strong> (plus any A-Rank).
        </p>
      </div>

      <div className="shiyu-card" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16 }}>
        <div>
          <div style={{ fontSize: 12, color: 'var(--text-grey)' }}>Turn Timer</div>
          <div style={{ fontSize: 20, fontFamily: 'var(--font-mono)', marginTop: 4 }}>30s per step</div>
        </div>
        <div>
          <div style={{ fontSize: 12, color: 'var(--text-grey)' }}>Extra Reserve Bank</div>
          <div style={{ fontSize: 20, fontFamily: 'var(--font-mono)', marginTop: 4 }}>180s (3:00) per player</div>
        </div>
        <div>
          <div style={{ fontSize: 12, color: 'var(--text-grey)' }}>Total Per Player</div>
          <div style={{ fontSize: 20, fontFamily: 'var(--font-mono)', marginTop: 4 }}>2 Bans • 6 Picks (2×3 Teams)</div>
        </div>
      </div>
    </div>
  );
}
