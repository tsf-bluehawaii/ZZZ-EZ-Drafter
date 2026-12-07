export type PlayerSide = 'player0' | 'player1';
export type PhaseType = 'ban' | 'pick';

export interface DraftStepDef {
  step: number;
  type: PhaseType;
  actor: PlayerSide;
  phase: 1 | 2;
}

export function clampBansPerPhase(bansPerPhase: number): number {
  if (!Number.isFinite(bansPerPhase)) return 1;
  return Math.max(0, Math.min(4, Math.floor(bansPerPhase)));
}

/**
 * Generates the draft sequence dynamically for 1-team (3v3) or 2-team (6v6) drafts
 * with customizable bans per phase (default 1 ban per side per phase).
 */
export function buildDraftFlow(
  teamCount: 1 | 2 = 2,
  bansPerPhase = 1
): DraftStepDef[] {
  const bans = clampBansPerPhase(bansPerPhase);
  const steps: Omit<DraftStepDef, 'step'>[] = [];

  // Phase 1
  for (let i = 0; i < bans; i++) {
    steps.push({ type: 'ban', actor: 'player0', phase: 1 });
    steps.push({ type: 'ban', actor: 'player1', phase: 1 });
  }
  steps.push(
    { type: 'pick', actor: 'player0', phase: 1 },
    { type: 'pick', actor: 'player1', phase: 1 },
    { type: 'pick', actor: 'player1', phase: 1 },
    { type: 'pick', actor: 'player0', phase: 1 },
    { type: 'pick', actor: 'player0', phase: 1 },
    { type: 'pick', actor: 'player1', phase: 1 }
  );

  // Phase 2 (swapped pick order)
  if (teamCount === 2) {
    for (let i = 0; i < bans; i++) {
      steps.push({ type: 'ban', actor: 'player0', phase: 2 });
      steps.push({ type: 'ban', actor: 'player1', phase: 2 });
    }
    steps.push(
      { type: 'pick', actor: 'player1', phase: 2 },
      { type: 'pick', actor: 'player0', phase: 2 },
      { type: 'pick', actor: 'player0', phase: 2 },
      { type: 'pick', actor: 'player1', phase: 2 },
      { type: 'pick', actor: 'player1', phase: 2 },
      { type: 'pick', actor: 'player0', phase: 2 }
    );
  }

  return steps.map((s, idx) => ({ ...s, step: idx + 1 }));
}

export const DRAFT_FLOW: readonly DraftStepDef[] = buildDraftFlow(2, 1);

export const DEFAULT_PICK_TIME_MS = 30_000;
export const DEFAULT_RESERVE_TIME_MS = 180_000;

/**
 * Designated Standard / Early S-Rank characters that qualify alongside A-Ranks
 * when the "1 A-Rank or Standard S-Rank per Team" ruleset is enabled.
 */
export const DESIGNATED_STANDARD_S_RANK_ENKA_IDS = new Set<string>([
  '1141', // Lycaon
  '1211', // Rina
  '1101', // Koleda
  '1041', // Soldier 11
  '1071', // Caesar
  '1241', // Zhu Yuan
  '1021', // Nekomata
  '1221', // Yanagi
  '1181', // Grace
]);

export const DESIGNATED_STANDARD_S_RANK_NAMES = new Set<string>([
  'lycaon',
  'rina',
  'koleda',
  'soldier 11',
  'caesar',
  'zhu yuan',
  'nekomata',
  'yanagi',
  'grace',
]);

export function isQualifyingStandardOrARank(agent: {
  rarity: number;
  enkaId: string;
  name: { en: string };
}): boolean {
  if (agent.rarity === 3) return true;
  if (DESIGNATED_STANDARD_S_RANK_ENKA_IDS.has(agent.enkaId)) return true;
  return DESIGNATED_STANDARD_S_RANK_NAMES.has(agent.name.en.trim().toLowerCase());
}

export const PALETTE = {
  bgDark: '#0f1010',
  bgSection: '#101010',
  bgDraft: '#141414',
  bgRow: '#181818',
  bgButton: '#202020',
  bgLight: '#2b2b2b',
  bgCard: '#2f2f2f',
  bgLightDark: '#313131',
  bgMain: '#484848',
  divider: '#272727',
  borderGrey: '#616161',
  borderGrey3e: '#3e3e3e',
  textGrey: '#B4B4B4',
  activeGreen: '#c3ff00',
  activeYellow: '#eeff00',
  activePick: '#ffe8aa',
  ban: '#ff8181',
  slotPickBorder: '#1d1d1d',
  red: '#ff2525',
} as const;

/** Faction background gradients */
export const FACTION_GRADIENTS: Record<number, string> = {
  [-1]: 'linear-gradient(90deg, #1d1d1d, #2f2f2f)',
  1: 'linear-gradient(90deg, #FFADC3, #A71E44)',
  2: 'linear-gradient(90deg, #A3A3A3, #3D3D3D)',
  3: 'linear-gradient(90deg, #FFC6AE, #855136)',
  4: 'linear-gradient(90deg, #EF6D3C, #97301E)',
  5: 'linear-gradient(90deg, #FDE781, #764948)',
  6: 'linear-gradient(90deg, #21B8C7, #0D474B)',
  7: 'linear-gradient(90deg, #76B3C3, #213448)',
  8: 'linear-gradient(90deg, #FFFFFF, #EE5252)',
  9: 'linear-gradient(90deg, #781ce9, #f6f8fc)',
  10: 'linear-gradient(90deg, #282027, #e1a543)',
  11: 'linear-gradient(90deg, #f4f0ef, #ae2112)',
  12: 'linear-gradient(90deg, #787ea7, #6d66fe)',
  13: 'linear-gradient(90deg, #42b8a6, #ff6cae)',
  14: 'linear-gradient(90deg, #ffe586, #181612)',
  15: 'linear-gradient(90deg, #eeaa50, #2261be)',
};

export interface AttributeMeta {
  id: number;
  label: string;
  iconPath: string;
}

export interface SpecialtyMeta {
  id: number;
  label: string;
  iconPath: string;
}

export const ATTRIBUTES: readonly AttributeMeta[] = [
  { id: 200, label: 'Physical', iconPath: 'assets/icons/attr-200.webp' },
  { id: 201, label: 'Fire', iconPath: 'assets/icons/attr-201.webp' },
  { id: 202, label: 'Ice', iconPath: 'assets/icons/attr-202.webp' },
  { id: 203, label: 'Electric', iconPath: 'assets/icons/attr-203.webp' },
  { id: 204, label: 'Wind', iconPath: 'assets/icons/attr-204.webp' },
  { id: 205, label: 'Ether', iconPath: 'assets/icons/attr-205.webp' },
  { id: 300, label: 'Lumiflux', iconPath: 'assets/icons/attr-300.webp' },
] as const;

export const SPECIALTIES: readonly SpecialtyMeta[] = [
  { id: 1, label: 'Attack', iconPath: 'assets/icons/spec-1.webp' },
  { id: 2, label: 'Stun', iconPath: 'assets/icons/spec-2.webp' },
  { id: 3, label: 'Anomaly', iconPath: 'assets/icons/spec-3.webp' },
  { id: 4, label: 'Support', iconPath: 'assets/icons/spec-4.webp' },
  { id: 5, label: 'Defense', iconPath: 'assets/icons/spec-5.webp' },
  { id: 6, label: 'Rupture', iconPath: 'assets/icons/spec-6.webp' },
  { id: 7, label: 'Armorer', iconPath: 'assets/icons/spec-7.webp' },
] as const;

export const ATTRIBUTE_BY_ID: Record<number, AttributeMeta> = Object.fromEntries(
  ATTRIBUTES.map((a) => [a.id, a])
);

export const SPECIALTY_BY_ID: Record<number, SpecialtyMeta> = Object.fromEntries(
  SPECIALTIES.map((s) => [s.id, s])
);
