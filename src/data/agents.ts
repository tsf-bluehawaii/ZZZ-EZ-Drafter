import rawAgents from './agents.json';
import type { AgentRecord } from '../engine/types.ts';

const STORAGE_KEY = 'zzz-drafter-agents-override-v1';
const BASE = import.meta.env?.BASE_URL ?? './';

const EXCLUDED_AGENT_IDS = new Set(['68f4d206e22e9d73d13ceb18']); // Soldier 0 - Anby (Buffed)
const EXCLUDED_ENKA_IDS = new Set(['1381_1']);

export function isExcludedAgent(agent: Pick<AgentRecord, '_id' | 'enkaId'>): boolean {
  return EXCLUDED_AGENT_IDS.has(agent._id) || EXCLUDED_ENKA_IDS.has(agent.enkaId);
}

let runtimeAgents: AgentRecord[] = (rawAgents as AgentRecord[]).filter((a) => !isExcludedAgent(a));
let agentById = new Map<string, AgentRecord>(runtimeAgents.map((a) => [a._id, a]));
let rosterVersion = 1;
const listeners = new Set<() => void>();

function rebuildMap() {
  agentById = new Map<string, AgentRecord>(runtimeAgents.map((a) => [a._id, a]));
  rosterVersion += 1;
  for (const fn of listeners) fn();
}

export function subscribeAgents(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function getRosterVersion(): number {
  return rosterVersion;
}

export function setRuntimeAgents(agents: AgentRecord[], persistToStorage = true): void {
  if (!Array.isArray(agents) || agents.length === 0) return;
  runtimeAgents = agents.filter((a) => !isExcludedAgent(a));
  if (persistToStorage && typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(runtimeAgents));
    } catch {
      // ignore quota errors
    }
  }
  rebuildMap();
}

export function mergeExternalAgents(extraAgents: AgentRecord[] | undefined): void {
  if (!Array.isArray(extraAgents) || extraAgents.length === 0) return;
  let changed = false;
  const next = [...runtimeAgents];
  for (const candidate of extraAgents) {
    if (!isExcludedAgent(candidate) && !agentById.has(candidate._id)) {
      next.push(candidate);
      changed = true;
    }
  }
  if (changed) {
    runtimeAgents = next;
    rebuildMap();
  }
}

export function getExtraAgentsBeyondBundled(): AgentRecord[] {
  const bundledIds = new Set((rawAgents as AgentRecord[]).map((a) => a._id));
  return runtimeAgents.filter((a) => !bundledIds.has(a._id));
}

export async function initAgentRoster(): Promise<void> {
  if (typeof window === 'undefined') return;
  if (window.zzzDesktop?.getCachedAgents) {
    try {
      const cached = await window.zzzDesktop.getCachedAgents();
      if (Array.isArray(cached) && cached.length > 0) {
        setRuntimeAgents(cached, false);
        return;
      }
    } catch {
      // fall through
    }
  }
  try {
    const raw = window.localStorage?.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AgentRecord[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        setRuntimeAgents(parsed, false);
      }
    }
  } catch {
    // ignore invalid storage
  }
}

export function getAllAgents(includeUnreleased = false): AgentRecord[] {
  const list = includeUnreleased
    ? runtimeAgents
    : runtimeAgents.filter((a) => a.isReleased);
  return [...list].sort((a, b) => {
    if (b.rarity !== a.rarity) return b.rarity - a.rarity;
    return a.name.en.localeCompare(b.name.en);
  });
}

export function getAgentById(id: string | null | undefined): AgentRecord | null {
  if (!id) return null;
  return agentById.get(id) ?? null;
}

export function getAgentByIdMap(): Map<string, AgentRecord> {
  return agentById;
}

export function getAgentAvatarUrl(agent: AgentRecord): string {
  return `${BASE}assets/agents/icons/${agent.enkaId}.webp?v=${rosterVersion}`;
}

export function getAgentPortraitUrl(agent: AgentRecord): string {
  return `${BASE}assets/agents/portraits/${agent.enkaId}.webp?v=${rosterVersion}`;
}

export function getAssetUrl(relativePath: string): string {
  const clean = relativePath.replace(/^\/+/, '');
  return `${BASE}${clean}`;
}
