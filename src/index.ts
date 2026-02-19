import { obsidianPlugin } from './plugin.ts';

export { obsidianPlugin } from './plugin.ts';
export { loadConfig, getPendingConfig, setPendingConfig, obsidianConfigSchema } from './config.ts';
export { ObsidianCliService } from './services/ObsidianCliService.ts';
export { obsidianRunAction } from './actions/runObsidian.ts';
export { obsidianStatusProvider } from './providers/status.ts';

export type {
  ObsidianCliProfile,
  ObsidianCommandRequest,
  ObsidianCommandResult,
  ObsidianOperation,
  ObsidianStatus,
  NormalizedObsidianConfig,
} from './types.ts';

export default obsidianPlugin;
