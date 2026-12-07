import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyAction,
  createInitialDraftState,
  getCurrentStep,
  getPickRequirementStatus,
  getRemainingTimes,
  handleTimerExpiry,
  validatePlayerTeams,
} from './draftEngine.ts';
import type { AgentRecord } from './types.ts';

function makeFakeAgents(): AgentRecord[] {
  const designatedNames = [
    'Lycaon',
    'Rina',
    'Koleda',
    'Soldier 11',
    'Caesar',
    'Zhu Yuan',
    'Nekomata',
    'Yanagi',
    'Grace',
  ];
  const list: AgentRecord[] = [];
  // 9 designated standard S-ranks
  designatedNames.forEach((name, idx) => {
    list.push({
      _id: `std-${idx + 1}`,
      enkaId: `std-${idx + 1}`,
      name: { en: name },
      rarity: 4,
      attribute: 200,
      specialty: 1,
      faction: 1,
      isReleased: true,
      avatarSrc: '',
      halfPortraitSrc: '',
    });
  });
  // 4 A-ranks
  for (let i = 0; i < 4; i++) {
    list.push({
      _id: `arank-${i + 1}`,
      enkaId: `arank-${i + 1}`,
      name: { en: `A-Rank ${i + 1}` },
      rarity: 3,
      attribute: 201,
      specialty: 2,
      faction: 1,
      isReleased: true,
      avatarSrc: '',
      halfPortraitSrc: '',
    });
  }
  // 16 Limited S-ranks (non-qualifying)
  for (let i = 0; i < 16; i++) {
    list.push({
      _id: `lim-${i + 1}`,
      enkaId: `lim-${i + 1}`,
      name: { en: `Limited S ${i + 1}` },
      rarity: 4,
      attribute: 202,
      specialty: 3,
      faction: 6,
      isReleased: true,
      avatarSrc: '',
      halfPortraitSrc: '',
    });
  }
  return list;
}

describe('ZZZ Drafter Engine', () => {
  it('enforces the exact 16-phase sequence including Phase 2 pick swap', () => {
    let state = createInitialDraftState({ roomCode: 'TEST01', timersEnabled: false });
    const agents = makeFakeAgents();
    const validIds = new Set(agents.map((a) => a._id));
    const agentsById = new Map(agents.map((a) => [a._id, a]));

    state = applyAction(state, { type: 'HOST_START' }, 'judge', 1000, validIds, agentsById).state;
    assert.equal(state.status, 'active');

    const expected: Array<[number, 'ban' | 'pick', 'player0' | 'player1']> = [
      [1, 'ban', 'player0'],
      [2, 'ban', 'player1'],
      [3, 'pick', 'player0'],
      [4, 'pick', 'player1'],
      [5, 'pick', 'player1'],
      [6, 'pick', 'player0'],
      [7, 'pick', 'player0'],
      [8, 'pick', 'player1'],
      [9, 'ban', 'player0'],
      [10, 'ban', 'player1'],
      [11, 'pick', 'player1'],
      [12, 'pick', 'player0'],
      [13, 'pick', 'player0'],
      [14, 'pick', 'player1'],
      [15, 'pick', 'player1'],
      [16, 'pick', 'player0'],
    ];

    for (let i = 0; i < expected.length; i++) {
      const [stepNum, type, actor] = expected[i];
      const current = getCurrentStep(state);
      assert.ok(current);
      assert.equal(current.step, stepNum);
      assert.equal(current.type, type);
      assert.equal(current.actor, actor);

      const wrongActor = actor === 'player0' ? 'player1' : 'player0';
      const rejected = applyAction(
        state,
        { type: 'CONFIRM_ACTION', agentId: agents[i]._id },
        wrongActor,
        1000 + i * 1000,
        validIds,
        agentsById
      );
      assert.ok(rejected.error);
      assert.equal(rejected.state.currentStepIndex, i);

      const res = applyAction(
        state,
        { type: 'CONFIRM_ACTION', agentId: agents[i]._id },
        actor,
        1000 + i * 1000,
        validIds,
        agentsById
      );
      assert.equal(res.error, undefined);
      state = res.state;
    }

    assert.equal(state.status, 'teams');
    assert.equal(state.players.player0.team0.length, 3);
    assert.equal(state.players.player0.team1.length, 3);
  });

  it('rejects duplicate bans or picks across the draft', () => {
    let state = createInitialDraftState({ roomCode: 'DUP001', timersEnabled: false });
    const agents = makeFakeAgents();
    const validIds = new Set(agents.map((a) => a._id));
    const agentsById = new Map(agents.map((a) => [a._id, a]));

    state = applyAction(state, { type: 'HOST_START' }, 'judge', 0, validIds, agentsById).state;
    state = applyAction(
      state,
      { type: 'CONFIRM_ACTION', agentId: agents[0]._id },
      'player0',
      100,
      validIds,
      agentsById
    ).state;

    const dup = applyAction(
      state,
      { type: 'CONFIRM_ACTION', agentId: agents[0]._id },
      'player1',
      200,
      validIds,
      agentsById
    );
    assert.ok(dup.error);
    assert.equal(dup.state.currentStepIndex, 1);
  });

  it('supports skipping turns and undoing steps including from teams back to step 16', () => {
    let state = createInitialDraftState({ roomCode: 'UNDO01', timersEnabled: false });
    const agents = makeFakeAgents();
    const validIds = new Set(agents.map((a) => a._id));
    const agentsById = new Map(agents.map((a) => [a._id, a]));
    state = applyAction(state, { type: 'HOST_START' }, 'judge', 0, validIds, agentsById).state;

    state = applyAction(state, { type: 'SKIP_TURN' }, 'player0', 100, validIds, agentsById).state;
    assert.equal(state.slots[0].agentId, null);
    assert.equal(state.currentStepIndex, 1);

    state = applyAction(state, { type: 'HOST_UNDO' }, 'judge', 200, validIds, agentsById).state;
    assert.equal(state.slots[0].agentId, undefined);
    assert.equal(state.currentStepIndex, 0);

    for (let i = 0; i < 16; i++) {
      const current = getCurrentStep(state)!;
      state = applyAction(
        state,
        { type: 'CONFIRM_ACTION', agentId: agents[i]._id },
        current.actor,
        300 + i * 100,
        validIds,
        agentsById
      ).state;
    }
    assert.equal(state.status, 'teams');

    state = applyAction(state, { type: 'HOST_UNDO' }, 'judge', 5000, validIds, agentsById).state;
    assert.equal(state.status, 'active');
    assert.equal(state.currentStepIndex, 15);
    assert.equal(state.slots[15].agentId, undefined);
  });

  it('tracks pickTime, reserve overflow, pause/continue, and expiry auto-resolve', () => {
    let state = createInitialDraftState({
      roomCode: 'TIME01',
      timersEnabled: true,
      pickTimeMs: 30_000,
      reserveTimeMs: 180_000,
    });
    const agents = makeFakeAgents();
    const validIds = new Set(agents.map((a) => a._id));
    const agentsById = new Map(agents.map((a) => [a._id, a]));

    state = applyAction(state, { type: 'READY', ready: true }, 'player0', 10_000, validIds, agentsById).state;
    assert.equal(state.status, 'waiting');
    state = applyAction(state, { type: 'READY', ready: true }, 'player1', 10_000, validIds, agentsById).state;
    assert.equal(state.status, 'active');

    const times = getRemainingTimes(state, 50_000);
    assert.equal(times.pickRemainingMs, 0);
    assert.equal(times.reserveRemainingMs.player0, 170_000);
    assert.equal(times.isUsingReserve, true);

    state = applyAction(state, { type: 'HOST_PAUSE' }, 'judge', 50_000, validIds, agentsById).state;
    assert.equal(state.status, 'paused');
    assert.equal(state.players.player0.reserveRemainingMs, 170_000);
    assert.equal(state.turnRemainingMsWhenPaused, 0);

    state = applyAction(state, { type: 'HOST_CONTINUE' }, 'judge', 80_000, validIds, agentsById).state;
    const afterResume = getRemainingTimes(state, 80_000);
    assert.equal(afterResume.reserveRemainingMs.player0, 170_000);

    state = handleTimerExpiry(state, 80_000 + 170_000, agents, () => 0);
    assert.equal(state.slots[0].agentId, null);
    assert.equal(state.currentStepIndex, 1);

    state = applyAction(
      state,
      { type: 'CONFIRM_ACTION', agentId: agents[0]._id },
      'player1',
      251_000,
      validIds,
      agentsById
    ).state;
    assert.equal(state.currentStepIndex, 2);
    state = handleTimerExpiry(state, 251_000 + 30_000 + 170_000, agents, () => 0);
    assert.equal(state.slots[2].agentId, agents[1]._id);
  });

  it('enforces 1 A-Rank or Standard S-Rank per phase (each team of 3) and team ready check', () => {
    let state = createInitialDraftState({
      roomCode: 'STD001',
      timersEnabled: false,
      requireStandardPerTeam: true,
    });
    const agents = makeFakeAgents();
    const validIds = new Set(agents.map((a) => a._id));
    const agentsById = new Map(agents.map((a) => [a._id, a]));

    state = applyAction(state, { type: 'HOST_START' }, 'judge', 0, validIds, agentsById).state;

    // Bans: step 1 & 2
    state = applyAction(state, { type: 'SKIP_TURN' }, 'player0', 10, validIds, agentsById).state;
    state = applyAction(state, { type: 'SKIP_TURN' }, 'player1', 20, validIds, agentsById).state;

    // P1 picks 2 Limited S in Phase 1 -> forced on 3rd pick of Phase 1 (step 7),
    // then picks 2 Limited S in Phase 2 -> forced on 3rd pick of Phase 2 (step 16).
    let limIdx = 1;
    let stdIdx = 1;
    for (let stepIdx = 2; stepIdx < 16; stepIdx++) {
      const current = getCurrentStep(state)!;
      if (current.type === 'ban') {
        state = applyAction(state, { type: 'SKIP_TURN' }, current.actor, 100 + stepIdx, validIds, agentsById).state;
        continue;
      }
      if (current.actor === 'player0') {
        const req = getPickRequirementStatus(state, 'player0', agentsById);
        const isThirdOfPhase1 = req.activePhase === 1 && req.phase1PicksDone === 2;
        const isThirdOfPhase2 = req.activePhase === 2 && req.phase2PicksDone === 2;

        if (isThirdOfPhase1 || isThirdOfPhase2) {
          assert.equal(req.mustPickQualifyingNow, true);

          // Limited S-rank MUST be rejected on the 3rd pick of that phase
          const badPick = applyAction(
            state,
            { type: 'CONFIRM_ACTION', agentId: `lim-${limIdx}` },
            'player0',
            100 + stepIdx,
            validIds,
            agentsById
          );
          assert.ok(badPick.error);

          // Skip MUST be rejected on the 3rd pick of that phase
          const badSkip = applyAction(
            state,
            { type: 'SKIP_TURN' },
            'player0',
            100 + stepIdx,
            validIds,
            agentsById
          );
          assert.ok(badSkip.error);

          const qId = isThirdOfPhase1 ? 'std-1' : 'arank-1';
          state = applyAction(
            state,
            { type: 'CONFIRM_ACTION', agentId: qId },
            'player0',
            100 + stepIdx,
            validIds,
            agentsById
          ).state;
        } else {
          assert.equal(req.mustPickQualifyingNow, false);
          state = applyAction(
            state,
            { type: 'CONFIRM_ACTION', agentId: `lim-${limIdx++}` },
            'player0',
            100 + stepIdx,
            validIds,
            agentsById
          ).state;
        }
      } else {
        // P2 picks designated S-ranks
        state = applyAction(
          state,
          { type: 'CONFIRM_ACTION', agentId: `std-${++stdIdx}` },
          'player1',
          100 + stepIdx,
          validIds,
          agentsById
        ).state;
      }
    }

    assert.equal(state.status, 'teams');
    const initValidation = validatePlayerTeams(state.players.player0, agentsById, true);
    assert.equal(initValidation.allValid, true);
    assert.equal(initValidation.team0Qualifying, 1);
    assert.equal(initValidation.team1Qualifying, 1);

    // Swap both qualifying agents into team0 -> team1 becomes invalid!
    state = applyAction(
      state,
      {
        type: 'SWAP_TEAM_SLOTS',
        side: 'player0',
        from: { team: 1, index: 2 },
        to: { team: 0, index: 0 },
      },
      'player0',
      900,
      validIds,
      agentsById
    ).state;

    const badValidation = validatePlayerTeams(state.players.player0, agentsById, true);
    assert.equal(badValidation.allValid, false);
    assert.equal(badValidation.team1Qualifying, 0);

    const rejectedReady = applyAction(
      state,
      { type: 'TEAM_READY', side: 'player0', ready: true },
      'player0',
      950,
      validIds,
      agentsById
    );
    assert.ok(rejectedReady.error);

    // Swap back and mark both ready
    state = applyAction(
      state,
      {
        type: 'SWAP_TEAM_SLOTS',
        side: 'player0',
        from: { team: 0, index: 0 },
        to: { team: 1, index: 2 },
      },
      'player0',
      960,
      validIds,
      agentsById
    ).state;

    state = applyAction(state, { type: 'TEAM_READY', side: 'player0', ready: true }, 'player0', 970, validIds, agentsById).state;
    state = applyAction(state, { type: 'TEAM_READY', side: 'player1', ready: true }, 'player1', 980, validIds, agentsById).state;
    assert.equal(state.status, 'finished');
  });

  it('allows host/local toggling 1 A/Std S rule before picks begin and blocks mid-pick toggle', () => {
    let state = createInitialDraftState({
      roomCode: 'TOG001',
      timersEnabled: false,
      requireStandardPerTeam: false,
    });
    const agents = makeFakeAgents();
    const validIds = new Set(agents.map((a) => a._id));
    const agentsById = new Map(agents.map((a) => [a._id, a]));

    state = applyAction(state, { type: 'HOST_START' }, 'judge', 0, validIds, agentsById).state;
    // Toggle ON during ban phase (no picks yet)
    state = applyAction(
      state,
      { type: 'HOST_SET_STANDARD_RULE', enabled: true },
      'judge',
      10,
      validIds,
      agentsById
    ).state;
    assert.equal(state.requireStandardPerTeam, true);

    // Complete bans and first pick
    state = applyAction(state, { type: 'SKIP_TURN' }, 'player0', 20, validIds, agentsById).state;
    state = applyAction(state, { type: 'SKIP_TURN' }, 'player1', 30, validIds, agentsById).state;
    state = applyAction(
      state,
      { type: 'CONFIRM_ACTION', agentId: 'lim-1' },
      'player0',
      40,
      validIds,
      agentsById
    ).state;

    // Mid-pick toggle should be rejected
    const blocked = applyAction(
      state,
      { type: 'HOST_SET_STANDARD_RULE', enabled: false },
      'judge',
      50,
      validIds,
      agentsById
    );
    assert.ok(blocked.error);
    assert.equal(blocked.state.requireStandardPerTeam, true);
  });

  it('supports 1-team (3v3) mode and custom ban counts with Standard/A-Rank enforcement', () => {
    let state = createInitialDraftState({
      roomCode: 'ONE001',
      timersEnabled: false,
      teamCount: 1,
      bansPerPhase: 2,
      requireStandardPerTeam: true,
    });
    const agents = makeFakeAgents();
    const validIds = new Set(agents.map((a) => a._id));
    const agentsById = new Map(agents.map((a) => [a._id, a]));

    // 1 team * 2 bans per side (4 bans) + 6 picks = 10 slots
    assert.equal(state.slots.length, 10);
    assert.equal(state.slots.filter((s) => s.type === 'ban').length, 4);
    assert.equal(state.slots.filter((s) => s.type === 'pick').length, 6);

    // Switch via HOST_SET_RULES before actions start
    state = applyAction(
      state,
      { type: 'HOST_SET_RULES', teamCount: 2, bansPerPhase: 2 },
      'judge',
      5,
      validIds,
      agentsById
    ).state;
    // 2 teams * 4 bans (8 bans) + 12 picks = 20 slots
    assert.equal(state.slots.length, 20);
    assert.equal(state.slots.filter((s) => s.type === 'ban').length, 8);

    // Switch back to 1 team with 2 bans per side
    state = applyAction(
      state,
      { type: 'HOST_SET_RULES', teamCount: 1, bansPerPhase: 2 },
      'judge',
      8,
      validIds,
      agentsById
    ).state;
    assert.equal(state.slots.length, 10);

    state = applyAction(state, { type: 'HOST_START' }, 'judge', 10, validIds, agentsById).state;

    // 4 bans first
    for (let b = 0; b < 4; b++) {
      const cur = getCurrentStep(state)!;
      assert.equal(cur.type, 'ban');
      state = applyAction(state, { type: 'SKIP_TURN' }, cur.actor, 20 + b, validIds, agentsById).state;
    }

    // Cannot change teamCount/bans after actions begin
    const blockedStructure = applyAction(
      state,
      { type: 'HOST_SET_RULES', bansPerPhase: 1 },
      'judge',
      29,
      validIds,
      agentsById
    );
    assert.ok(blockedStructure.error);

    // 6 picks (3 per player): P1 picks 2 Limited S, then forced on 3rd pick
    let limIdx = 1;
    let stdIdx = 1;
    for (let p = 0; p < 6; p++) {
      const cur = getCurrentStep(state)!;
      assert.equal(cur.type, 'pick');
      assert.equal(cur.phase, 1);
      if (cur.actor === 'player0') {
        const req = getPickRequirementStatus(state, 'player0', agentsById);
        if (req.phase1PicksDone < 2) {
          assert.equal(req.mustPickQualifyingNow, false);
          state = applyAction(
            state,
            { type: 'CONFIRM_ACTION', agentId: `lim-${limIdx++}` },
            'player0',
            40 + p,
            validIds,
            agentsById
          ).state;
        } else {
          assert.equal(req.mustPickQualifyingNow, true);
          const bad = applyAction(
            state,
            { type: 'CONFIRM_ACTION', agentId: `lim-${limIdx}` },
            'player0',
            40 + p,
            validIds,
            agentsById
          );
          assert.ok(bad.error);
          state = applyAction(
            state,
            { type: 'CONFIRM_ACTION', agentId: 'arank-1' },
            'player0',
            40 + p,
            validIds,
            agentsById
          ).state;
        }
      } else {
        state = applyAction(
          state,
          { type: 'CONFIRM_ACTION', agentId: `std-${stdIdx++}` },
          'player1',
          40 + p,
          validIds,
          agentsById
        ).state;
      }
    }

    assert.equal(state.status, 'teams');
    const v = validatePlayerTeams(state.players.player0, agentsById, true, 1);
    assert.equal(v.allValid, true);

    // Swapping into team1 is blocked in 1-team mode
    const badSwap = applyAction(
      state,
      {
        type: 'SWAP_TEAM_SLOTS',
        side: 'player0',
        from: { team: 0, index: 0 },
        to: { team: 1, index: 0 },
      },
      'player0',
      80,
      validIds,
      agentsById
    );
    assert.ok(badSwap.error);

    state = applyAction(state, { type: 'TEAM_READY', side: 'player0', ready: true }, 'player0', 90, validIds, agentsById).state;
    state = applyAction(state, { type: 'TEAM_READY', side: 'player1', ready: true }, 'player1', 95, validIds, agentsById).state;
    assert.equal(state.status, 'finished');
  });
});
