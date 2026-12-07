import { getAllAgents, isExcludedAgent, setRuntimeAgents } from '../data/agents.ts';
import type { AgentRecord } from '../engine/types.ts';

export interface UpdateCheckSummary {
  ok: boolean;
  upToDate: boolean;
  totalRemote: number;
  newAgents: AgentRecord[];
  missingIconsCount: number;
  error?: string;
}

export interface UpdateApplySummary {
  ok: boolean;
  totalAgents: number;
  downloadedFiles: number;
  error?: string;
}

export async function checkForAgentUpdates(): Promise<UpdateCheckSummary> {
  const currentIds = getAllAgents(true).map((a) => a._id);

  if (window.zzzDesktop?.checkAgentUpdates) {
    const res = await window.zzzDesktop.checkAgentUpdates(currentIds);
    if (!res.ok) {
      return {
        ok: false,
        upToDate: false,
        totalRemote: 0,
        newAgents: [],
        missingIconsCount: 0,
        error: res.error || 'Update check failed.',
      };
    }
    return {
      ok: true,
      upToDate: res.newAgents.length === 0 && res.missingIconsCount === 0,
      totalRemote: res.totalRemote,
      newAgents: res.newAgents,
      missingIconsCount: res.missingIconsCount,
    };
  }

  // Web fallback: attempt direct fetch (requires CORS if cross-origin)
  try {
    const response = await fetch('https://shiyu.darte.gg/api/shiyu/agents');
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const remote = ((await response.json()) as AgentRecord[]).filter((a) => !isExcludedAgent(a));
    const known = new Set(currentIds);
    const newAgents = remote.filter((a) => !known.has(a._id));
    return {
      ok: true,
      upToDate: newAgents.length === 0,
      totalRemote: remote.length,
      newAgents,
      missingIconsCount: newAgents.length,
    };
  } catch (err) {
    return {
      ok: false,
      upToDate: false,
      totalRemote: 0,
      newAgents: [],
      missingIconsCount: 0,
      error:
        'Browser security (CORS) blocked direct checks to the remote API. Use the ZZZ-Drafter.exe desktop app to auto-update icons, or import an updated agents.json.',
    };
  }
}

export async function applyAgentUpdates(): Promise<UpdateApplySummary> {
  if (window.zzzDesktop?.applyAgentUpdates) {
    const res = await window.zzzDesktop.applyAgentUpdates();
    if (!res.ok) {
      return {
        ok: false,
        totalAgents: getAllAgents(true).length,
        downloadedFiles: 0,
        error: res.error || 'Failed to download updates.',
      };
    }
    setRuntimeAgents(res.agents, false);
    return {
      ok: true,
      totalAgents: res.agents.length,
      downloadedFiles: res.downloadedFiles,
    };
  }

  try {
    const response = await fetch('https://shiyu.darte.gg/api/shiyu/agents');
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const remote = ((await response.json()) as AgentRecord[]).filter((a) => !isExcludedAgent(a));
    setRuntimeAgents(remote, true);
    return {
      ok: true,
      totalAgents: remote.length,
      downloadedFiles: 0,
    };
  } catch (err) {
    return {
      ok: false,
      totalAgents: getAllAgents(true).length,
      downloadedFiles: 0,
      error: err instanceof Error ? err.message : 'Unable to apply update in browser.',
    };
  }
}
