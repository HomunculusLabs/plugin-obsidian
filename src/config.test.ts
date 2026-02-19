import path from 'node:path';
import { describe, expect, it } from 'bun:test';
import { loadConfig } from './config.ts';

describe('obsidian config', () => {
  it('loads canonical env keys with defaults', () => {
    const cfg = loadConfig({
      OBSIDIAN_VAULT_PATH: '/tmp/my-vault',
    });

    expect(cfg.cliPath).toBe('obsidian');
    expect(cfg.vaultPath).toContain('/tmp/my-vault');
    expect(cfg.allowedOperations).toContain('files');
    expect(cfg.allowedOperations).toContain('search');
    expect(cfg.allowedOperations).toContain('tasks');
    expect(cfg.enableWrites).toBe(false);
    expect(cfg.timeoutMs).toBe(15_000);
    expect(cfg.maxOutputChars).toBe(12_000);
  });

  it('supports legacy OBSIDAN_* aliases', () => {
    const cfg = loadConfig({
      OBSIDAN_CLI_PATH: '/usr/local/bin/obsidan',
      OBSIDAN_VAULT_PATH: '/tmp/alias-vault',
    });

    expect(cfg.cliPath).toBe('/usr/local/bin/obsidan');
    expect(cfg.vaultPath).toContain('/tmp/alias-vault');
  });

  it('resolves relative CLI paths while preserving command names', () => {
    const commandCfg = loadConfig({
      OBSIDIAN_CLI_PATH: 'obsidian',
      OBSIDIAN_VAULT_PATH: '/tmp/my-vault',
    });

    const relativeCfg = loadConfig({
      OBSIDIAN_CLI_PATH: './bin/obsidian',
      OBSIDIAN_VAULT_PATH: '/tmp/my-vault',
    });

    expect(commandCfg.cliPath).toBe('obsidian');
    expect(relativeCfg.cliPath).toBe(path.resolve('./bin/obsidian'));
  });

  it('parses, deduplicates, and canonicalizes allowed operations', () => {
    const cfg = loadConfig({
      OBSIDIAN_VAULT_PATH: '/tmp/my-vault',
      OBSIDIAN_ALLOWED_OPERATIONS: 'list,search,read,search,append,dev:open',
      OBSIDIAN_ENABLE_WRITES: 'true',
    });

    expect(cfg.allowedOperations).toEqual(['files', 'search', 'read', 'append', 'devtools']);
    expect(cfg.enableWrites).toBe(true);
  });

  it('prefers OBSIDIAN_ALLOWED_COMMANDS when provided', () => {
    const cfg = loadConfig({
      OBSIDIAN_VAULT_PATH: '/tmp/my-vault',
      OBSIDIAN_ALLOWED_COMMANDS: 'tasks,task,search',
      OBSIDIAN_ALLOWED_OPERATIONS: 'read,append',
    });

    expect(cfg.allowedOperations).toEqual(['tasks', 'task', 'search']);
  });

  it('rejects missing vault path', () => {
    expect(() => loadConfig({})).toThrow('OBSIDIAN_VAULT_PATH is required');
  });
});
