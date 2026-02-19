import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import type { IAgentRuntime } from '@elizaos/core';
import { OBSIDIAN_CANONICAL_OPERATIONS, type NormalizedObsidianConfig } from '../types.ts';
import { ObsidianCliService } from './ObsidianCliService.ts';

function makeConfig(vaultPath: string): NormalizedObsidianConfig {
  return {
    cliPath: 'obsidian',
    vaultPath,
    allowedOperations: [...OBSIDIAN_CANONICAL_OPERATIONS],
    enableWrites: false,
    timeoutMs: 15_000,
    maxOutputChars: 100,
    cliProfile: 'default-v1',
  };
}

describe('ObsidianCliService guardrails and parity', () => {
  let tempDir: string;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'obsidian-plugin-test-'));
  });

  afterEach(async () => {
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it('blocks operations that are not allowlisted', async () => {
    const service = new ObsidianCliService({} as IAgentRuntime, async () => ({
      stdout: '',
      stderr: '',
    }));
    const cfg = makeConfig(tempDir);
    cfg.allowedOperations = ['files'];
    service.configure(cfg);

    const result = await service.run('room-1', {
      operation: 'search',
      args: { query: 'todo' },
    });

    expect(result.status).toBe('failed');
    expect(result.error).toContain("Operation 'search' is not enabled");
  });

  it('blocks write operations unless writes are enabled', async () => {
    const service = new ObsidianCliService({} as IAgentRuntime, async () => ({
      stdout: '',
      stderr: '',
    }));
    service.configure(makeConfig(tempDir));

    const result = await service.run('room-1', {
      operation: 'create',
      notePath: 'notes/today.md',
      content: 'hello',
    });

    expect(result.status).toBe('failed');
    expect(result.error).toContain('Write operations are disabled');
  });

  it('blocks mixed commands that become mutating via create=true when writes are disabled', async () => {
    const service = new ObsidianCliService({} as IAgentRuntime, async () => ({
      stdout: '',
      stderr: '',
    }));
    service.configure(makeConfig(tempDir));

    const folderResult = await service.run('room-1', {
      operation: 'folder',
      args: {
        path: 'Daily',
        create: true,
      },
    });

    const dailyPathResult = await service.run('room-1', {
      operation: 'daily:path',
      args: {
        create: 'true',
      },
    });

    expect(folderResult.status).toBe('failed');
    expect(folderResult.error).toContain('Write operations are disabled');
    expect(dailyPathResult.status).toBe('failed');
    expect(dailyPathResult.error).toContain('Write operations are disabled');
  });

  it('allows non-mutating folder checks when writes are disabled', async () => {
    let args: string[] = [];

    const service = new ObsidianCliService(
      {} as IAgentRuntime,
      async (_cmd, argv) => {
        args = argv;
        return {
          stdout: 'ok',
          stderr: '',
        };
      }
    );
    service.configure(makeConfig(tempDir));

    const result = await service.run('room-1', {
      operation: 'folder',
      args: {
        path: 'Daily',
      },
    });

    expect(result.status).toBe('completed');
    expect(args).toEqual(['folder', 'path=Daily']);
  });

  it('rejects path traversal outside vault', async () => {
    const service = new ObsidianCliService({} as IAgentRuntime, async () => ({
      stdout: '',
      stderr: '',
    }));
    service.configure(makeConfig(tempDir));

    const result = await service.run('room-1', {
      operation: 'read',
      args: { path: '../secrets.md' },
    });

    expect(result.status).toBe('failed');
    expect(result.error).toContain('must stay inside the configured vault path');
  });

  it('rejects symlinked path arguments that escape the vault', async () => {
    const outsideDir = await fs.mkdtemp(path.join(os.tmpdir(), 'obsidian-outside-test-'));
    try {
      await fs.symlink(outsideDir, path.join(tempDir, 'escape'));

      const service = new ObsidianCliService({} as IAgentRuntime, async () => ({
        stdout: '',
        stderr: '',
      }));
      service.configure(makeConfig(tempDir));

      const result = await service.run('room-1', {
        operation: 'read',
        args: { path: 'escape/secret.md' },
      });

      expect(result.status).toBe('failed');
      expect(result.error).toContain('resolves outside of the configured vault path');
    } finally {
      await fs.rm(outsideDir, { recursive: true, force: true });
    }
  });

  it('passes command and args separately with official search syntax and vault cwd', async () => {
    let command = '';
    let args: string[] = [];
    let options: { timeoutMs: number; maxOutputChars: number; cwd: string } | null = null;

    const service = new ObsidianCliService(
      {} as IAgentRuntime,
      async (cmd, argv, opts) => {
        command = cmd;
        args = argv;
        options = opts;
        return {
          stdout: 'ok',
          stderr: '',
        };
      }
    );
    service.configure(makeConfig(tempDir));

    const result = await service.run('room-1', {
      operation: 'search',
      query: 'meeting notes',
    });

    expect(result.status).toBe('completed');
    expect(command).toBe('obsidian');
    expect(args).toEqual(['search', 'query=meeting notes']);

    if (!options) {
      throw new Error('executor options were not captured');
    }

    expect(options.cwd).toBe(tempDir);
    expect(options.timeoutMs).toBe(15_000);
    expect(options.maxOutputChars).toBe(100);
  });

  it('maps legacy list alias to files and ignores limit', async () => {
    let args: string[] = [];

    const service = new ObsidianCliService(
      {} as IAgentRuntime,
      async (_cmd, argv) => {
        args = argv;
        return {
          stdout: 'ok',
          stderr: '',
        };
      }
    );
    service.configure(makeConfig(tempDir));

    const result = await service.run('room-1', {
      operation: 'list',
      limit: 10,
    });

    expect(result.status).toBe('completed');
    expect(result.operation).toBe('files');
    expect(args).toEqual(['files']);
  });

  it('supports full-parity commands with mixed key/value + flag args', async () => {
    let args: string[] = [];

    await fs.mkdir(path.join(tempDir, 'Daily'), { recursive: true });

    const service = new ObsidianCliService(
      {} as IAgentRuntime,
      async (_cmd, argv) => {
        args = argv;
        return {
          stdout: 'ok',
          stderr: '',
        };
      }
    );
    service.configure(makeConfig(tempDir));

    const result = await service.run('room-1', {
      operation: 'tasks',
      args: {
        folder: 'Daily',
        open: true,
        limit: 25,
      },
    });

    expect(result.status).toBe('completed');
    expect(args).toEqual(['tasks', 'folder=Daily', 'open', 'limit=25']);
  });

  it('rejects unsupported args for canonical files operation', async () => {
    const service = new ObsidianCliService({} as IAgentRuntime, async () => ({
      stdout: '',
      stderr: '',
    }));
    service.configure(makeConfig(tempDir));

    const result = await service.run('room-1', {
      operation: 'files',
      args: {
        limit: 10,
      },
    });

    expect(result.status).toBe('failed');
    expect(result.error).toContain("Argument 'limit' is not supported for operation 'files'.");
  });

  it('rejects vault override arguments to preserve vault boundary', async () => {
    const service = new ObsidianCliService({} as IAgentRuntime, async () => ({
      stdout: '',
      stderr: '',
    }));
    service.configure(makeConfig(tempDir));

    const result = await service.run('room-1', {
      operation: 'search',
      args: {
        Vault: 'Work',
        query: 'roadmap',
      },
    });

    expect(result.status).toBe('failed');
    expect(result.error).toContain("'vault' override is not allowed");
  });

  it('supports --copy as a global flag', async () => {
    let args: string[] = [];

    const service = new ObsidianCliService(
      {} as IAgentRuntime,
      async (_cmd, argv) => {
        args = argv;
        return {
          stdout: 'ok',
          stderr: '',
        };
      }
    );
    service.configure(makeConfig(tempDir));

    const result = await service.run('room-1', {
      operation: 'search',
      args: {
        query: 'roadmap',
        copy: true,
      },
    });

    expect(result.status).toBe('completed');
    expect(args).toEqual(['search', 'query=roadmap', '--copy']);
  });

  it('rejects invalid argument keys', async () => {
    const service = new ObsidianCliService({} as IAgentRuntime, async () => ({
      stdout: '',
      stderr: '',
    }));
    service.configure(makeConfig(tempDir));

    const result = await service.run('room-1', {
      operation: 'search',
      args: {
        'bad key': 'value',
        query: 'roadmap',
      },
    });

    expect(result.status).toBe('failed');
    expect(result.error).toContain("Argument 'bad key' is not supported for operation 'search'.");
  });

  it('rejects null bytes in argument values', async () => {
    const service = new ObsidianCliService({} as IAgentRuntime, async () => ({
      stdout: '',
      stderr: '',
    }));
    service.configure(makeConfig(tempDir));

    const result = await service.run('room-1', {
      operation: 'search',
      args: {
        query: 'hello\0world',
      },
    });

    expect(result.status).toBe('failed');
    expect(result.error).toContain("'query' cannot contain null bytes.");
  });

  it('uses official create and append syntax with key=value args', async () => {
    const capturedArgs: string[][] = [];

    const service = new ObsidianCliService(
      {} as IAgentRuntime,
      async (_cmd, argv) => {
        capturedArgs.push(argv);
        return {
          stdout: 'ok',
          stderr: '',
        };
      }
    );

    const cfg = makeConfig(tempDir);
    cfg.enableWrites = true;
    service.configure(cfg);

    await fs.mkdir(path.join(tempDir, 'notes'), { recursive: true });

    const createResult = await service.run('room-1', {
      operation: 'create',
      notePath: 'notes/today.md',
      content: 'hello create',
    });

    const appendResult = await service.run('room-1', {
      operation: 'append',
      notePath: 'notes/today.md',
      content: 'hello append',
    });

    expect(createResult.status).toBe('completed');
    expect(appendResult.status).toBe('completed');
    expect(capturedArgs).toEqual([
      ['create', 'path=notes/today.md', 'content=hello create'],
      ['append', 'path=notes/today.md', 'content=hello append'],
    ]);
  });

  it('truncates long output to configured size', async () => {
    const service = new ObsidianCliService(
      {} as IAgentRuntime,
      async () => ({
        stdout: 'x'.repeat(200),
        stderr: '',
      })
    );

    const cfg = makeConfig(tempDir);
    cfg.maxOutputChars = 50;
    service.configure(cfg);

    const result = await service.run('room-1', {
      operation: 'files',
      args: {},
    });

    expect(result.status).toBe('completed');
    expect(result.truncated).toBe(true);
    expect(result.output.endsWith('…[truncated]')).toBe(true);
  });
});
