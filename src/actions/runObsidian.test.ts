import { describe, expect, it } from 'bun:test';
import type { IAgentRuntime, Memory } from '@elizaos/core';
import { obsidianRunAction } from './runObsidian.ts';
import type { ObsidianCommandRequest } from '../types.ts';

function makeMessage(): Memory {
  return {
    roomId: 'room-1',
    content: {
      source: 'test',
      text: 'test',
    },
  } as unknown as Memory;
}

describe('obsidianRunAction request parsing', () => {
  it('passes canonical command + args through to the service', async () => {
    let capturedRequest: ObsidianCommandRequest | null = null;

    const service = {
      getStatus: () => ({ ready: true }),
      run: async (_roomId: string, request: ObsidianCommandRequest) => {
        capturedRequest = request;
        return {
          status: 'completed' as const,
          operation: request.operation,
          output: 'ok',
        };
      },
    };

    const runtime = {
      getService: () => service,
    } as unknown as IAgentRuntime;

    const result = await obsidianRunAction.handler(
      runtime,
      makeMessage(),
      undefined,
      {
        parameters: {
          operation: 'tasks',
          args: {
            folder: 'Daily',
            open: true,
          },
        },
      }
    );

    expect(result.success).toBe(true);
    expect(capturedRequest).not.toBeNull();
    expect(capturedRequest?.operation).toBe('tasks');
    expect(capturedRequest?.args).toEqual({ folder: 'Daily', open: true });
  });

  it('maps legacy aliases and fields to canonical request shape', async () => {
    let capturedRequest: ObsidianCommandRequest | null = null;
    let callbackText = '';

    const service = {
      getStatus: () => ({ ready: true }),
      run: async (_roomId: string, request: ObsidianCommandRequest) => {
        capturedRequest = request;
        return {
          status: 'completed' as const,
          operation: request.operation,
          output: 'ok',
        };
      },
    };

    const runtime = {
      getService: () => service,
    } as unknown as IAgentRuntime;

    const result = await obsidianRunAction.handler(
      runtime,
      makeMessage(),
      undefined,
      {
        parameters: {
          operation: 'list',
          limit: 10,
        },
      },
      async (content) => {
        callbackText = content.text ?? '';
      }
    );

    expect(result.success).toBe(true);
    expect(capturedRequest).not.toBeNull();
    expect(capturedRequest?.operation).toBe('files');
    expect(capturedRequest?.args).toBeUndefined();
    expect(callbackText).toContain("operation 'list' maps to canonical command 'files'");
  });

  it('rejects invalid args payload types', async () => {
    const runtime = {
      getService: () => ({
        getStatus: () => ({ ready: true }),
        run: async () => {
          throw new Error('should not be called');
        },
      }),
    } as unknown as IAgentRuntime;

    const result = await obsidianRunAction.handler(
      runtime,
      makeMessage(),
      undefined,
      {
        parameters: {
          operation: 'search',
          args: 'not-an-object',
        },
      }
    );

    expect(result.success).toBe(false);
    expect(result.error).toContain('Missing or invalid Obsidian parameters');
  });
});
