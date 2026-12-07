/// <reference types="vite/client" />

import type { AgentRecord } from './engine/types.ts';

export interface AgentUpdateCheckResult {
  ok: boolean;
  totalRemote: number;
  newAgents: AgentRecord[];
  missingIconsCount: number;
  error?: string;
}

export interface AgentUpdateApplyResult {
  ok: boolean;
  addedCount: number;
  downloadedFiles: number;
  agents: AgentRecord[];
  error?: string;
}

declare global {
  interface Window {
    zzzDesktop?: {
      isDesktop: boolean;
      getCachedAgents: () => Promise<AgentRecord[] | null>;
      checkAgentUpdates: (currentIds: string[]) => Promise<AgentUpdateCheckResult>;
      applyAgentUpdates: () => Promise<AgentUpdateApplyResult>;
    };
  }
}
