import type { Plugin } from '@elizaos/core';
import { logger } from '@elizaos/core';
import { z } from 'zod';
import { loadConfig, setPendingConfig } from './config.ts';
import { obsidianRunAction } from './actions/runObsidian.ts';
import { obsidianStatusProvider } from './providers/status.ts';
import { ObsidianCliService } from './services/ObsidianCliService.ts';

export const obsidianPlugin: Plugin = {
  name: 'obsidian',
  description:
    'Safe Obsidian CLI integration with full command-surface parity, runtime guardrails, and compatibility aliases.',

  get config() {
    return {
      OBSIDIAN_CLI_PATH: process.env.OBSIDIAN_CLI_PATH,
      OBSIDAN_CLI_PATH: process.env.OBSIDAN_CLI_PATH,
      OBSIDIAN_VAULT_PATH: process.env.OBSIDIAN_VAULT_PATH,
      OBSIDAN_VAULT_PATH: process.env.OBSIDAN_VAULT_PATH,
      OBSIDIAN_ALLOWED_COMMANDS: process.env.OBSIDIAN_ALLOWED_COMMANDS,
      OBSIDIAN_ALLOWED_OPERATIONS: process.env.OBSIDIAN_ALLOWED_OPERATIONS,
      OBSIDIAN_ENABLE_WRITES: process.env.OBSIDIAN_ENABLE_WRITES,
      OBSIDIAN_TIMEOUT_MS: process.env.OBSIDIAN_TIMEOUT_MS,
      OBSIDIAN_MAX_OUTPUT_CHARS: process.env.OBSIDIAN_MAX_OUTPUT_CHARS,
      OBSIDIAN_CLI_PROFILE: process.env.OBSIDIAN_CLI_PROFILE,
    };
  },

  async init(config: Record<string, string>) {
    logger.info('Obsidian: initializing plugin');

    try {
      const normalizedConfig = loadConfig(config);
      setPendingConfig(normalizedConfig);

      for (const [key, value] of Object.entries(config)) {
        if (value) {
          process.env[key] = value;
        }
      }

      process.env.OBSIDIAN_CLI_PATH = normalizedConfig.cliPath;
      process.env.OBSIDIAN_VAULT_PATH = normalizedConfig.vaultPath;
      process.env.OBSIDIAN_ENABLE_WRITES = String(normalizedConfig.enableWrites);
      process.env.OBSIDIAN_TIMEOUT_MS = String(normalizedConfig.timeoutMs);
      process.env.OBSIDIAN_MAX_OUTPUT_CHARS = String(normalizedConfig.maxOutputChars);
      process.env.OBSIDIAN_ALLOWED_COMMANDS = normalizedConfig.allowedOperations.join(',');
      process.env.OBSIDIAN_ALLOWED_OPERATIONS = normalizedConfig.allowedOperations.join(',');
      process.env.OBSIDIAN_CLI_PROFILE = normalizedConfig.cliProfile;

      logger.info(
        `Obsidian: plugin initialized (vault=${normalizedConfig.vaultPath}, writes=${normalizedConfig.enableWrites ? 'on' : 'off'})`
      );
    } catch (error) {
      if (error instanceof z.ZodError) {
        const errorMessage =
          error.issues?.map((issue) => issue.message).join(', ') || 'Unknown validation error';
        throw new Error(`Obsidian plugin configuration error: ${errorMessage}`);
      }

      throw new Error(
        `Obsidian plugin initialization failed: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  },

  services: [ObsidianCliService],
  actions: [obsidianRunAction],
  providers: [obsidianStatusProvider],
};

export default obsidianPlugin;
