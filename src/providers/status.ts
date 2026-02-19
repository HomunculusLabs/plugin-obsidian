import {
  type IAgentRuntime,
  type Memory,
  type Provider,
  type ProviderResult,
  type State,
} from '@elizaos/core';
import { ObsidianCliService } from '../services/ObsidianCliService.ts';

const ALLOWED_OPERATION_PREVIEW_LIMIT = 12;

export const obsidianStatusProvider: Provider = {
  name: 'OBSIDIAN_STATUS',
  description:
    'Provides Obsidian plugin status including readiness, write capability, and command allowlist coverage.',

  get: async (
    runtime: IAgentRuntime,
    _message: Memory,
    _state: State | undefined
  ): Promise<ProviderResult> => {
    const service = runtime.getService('obsidian') as ObsidianCliService | null;

    if (!service) {
      return {
        text: 'Obsidian plugin is not active (service not found).',
        values: { obsidianAvailable: false },
        data: { available: false },
      };
    }

    const status = service.getStatus();
    const allowedPreview = status.allowedOperations.slice(0, ALLOWED_OPERATION_PREVIEW_LIMIT);
    const remainingCount = Math.max(0, status.allowedOperations.length - allowedPreview.length);

    const lines = [
      `Obsidian CLI: ${status.cliPath}`,
      `Vault: ${status.vaultPath}`,
      `Ready: ${status.ready ? 'yes' : 'no'}`,
      `Write operations: ${status.writesEnabled ? 'enabled' : 'disabled'}`,
      `Allowed operations (${status.allowedOperations.length}): ${allowedPreview.join(', ') || '(none)'}${remainingCount > 0 ? ` (+${remainingCount} more)` : ''}`,
      "Mode: full command parity (legacy aliases like 'list' and 'dev:open' are supported).",
    ];

    if (status.lastError) {
      lines.push(`Last error: ${status.lastError}`);
    }

    return {
      text: lines.join('\n'),
      values: {
        obsidianAvailable: true,
        obsidianReady: status.ready,
        obsidianWritesEnabled: status.writesEnabled,
        obsidianAllowedOperationCount: status.allowedOperations.length,
      },
      data: {
        ...status,
        available: true,
      },
    };
  },
};

export default obsidianStatusProvider;
