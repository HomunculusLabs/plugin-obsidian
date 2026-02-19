import {
  type Action,
  type ActionResult,
  type HandlerCallback,
  type HandlerOptions,
  type IAgentRuntime,
  type Memory,
  type State,
} from '@elizaos/core';
import {
  type ObsidianArgValue,
  type ObsidianCommandRequest,
  toCanonicalObsidianOperation,
} from '../types.ts';
import { ObsidianCliService } from '../services/ObsidianCliService.ts';

type OptionsLike = HandlerOptions & {
  parameters?: Record<string, unknown>;
};

interface ParsedRequest {
  request: ObsidianCommandRequest;
  compatibilityNotes: string[];
}

const RESERVED_PARAMETER_KEYS = new Set([
  'operation',
  'command',
  'args',
  'notePath',
  'query',
  'content',
  'limit',
]);

export const obsidianRunAction: Action = {
  name: 'OBSIDIAN_RUN',
  similes: ['OBSIDAN_RUN', 'OBSIDIAN_CLI', 'OBSIDIAN_QUERY'],
  description:
    'Run any Obsidian CLI command through the plugin service using operation + args (with legacy compatibility aliases).',

  validate: async (
    runtime: IAgentRuntime,
    _message: Memory,
    _state: State | undefined
  ): Promise<boolean> => {
    const service = runtime.getService('obsidian') as ObsidianCliService | null;
    return Boolean(service?.getStatus().ready);
  },

  handler: async (
    runtime: IAgentRuntime,
    message: Memory,
    _state: State | undefined,
    options: OptionsLike = {},
    callback?: HandlerCallback
  ): Promise<ActionResult> => {
    const service = runtime.getService('obsidian') as ObsidianCliService | null;
    if (!service) {
      const error = 'Obsidian service not available. Is the plugin configured correctly?';
      if (callback) {
        await callback({ text: error, source: message.content.source });
      }
      return { success: false, error };
    }

    const parsedRequest = parseRequest(options);
    if (!parsedRequest) {
      const error =
        'Missing or invalid Obsidian parameters. Provide operation/command and optional args in options.parameters.';
      if (callback) {
        await callback({ text: error, source: message.content.source });
      }
      return { success: false, error };
    }

    const { request, compatibilityNotes: parserCompatibilityNotes } = parsedRequest;
    const result = await service.run(message.roomId as string, request);

    if (result.status === 'failed') {
      const errorMessage = result.error ?? 'Obsidian command failed.';
      if (callback) {
        await callback({
          text: `❌ ${errorMessage}`,
          source: message.content.source,
        });
      }
      return {
        success: false,
        error: errorMessage,
        text: errorMessage,
        data: {
          ...result,
          ...(parserCompatibilityNotes.length
            ? { compatibilityNotes: parserCompatibilityNotes }
            : {}),
        },
      };
    }

    const responseText = [
      `✅ Obsidian ${result.operation} completed.`,
      result.output || '(no output)',
      ...parserCompatibilityNotes,
    ].join('\n\n');

    if (callback) {
      await callback({
        text: responseText,
        source: message.content.source,
      });
    }

    return {
      success: true,
      text: responseText,
      data: {
        ...result,
        ...(parserCompatibilityNotes.length
          ? { compatibilityNotes: parserCompatibilityNotes }
          : {}),
      },
    };
  },

  examples: [
    [
      {
        name: '{{name1}}',
        content: {
          text: 'Find open tasks in my Daily folder',
          metadata: {
            parameters: {
              operation: 'tasks',
              args: {
                folder: 'Daily',
                open: true,
              },
            },
          },
        },
      },
      {
        name: '{{name2}}',
        content: {
          text: '✅ Obsidian tasks completed.',
          actions: ['OBSIDIAN_RUN'],
        },
      },
    ],
  ],
};

function parseRequest(options: OptionsLike): ParsedRequest | null {
  const source =
    (typeof options.parameters === 'object' && options.parameters
      ? options.parameters
      : options) ?? {};

  const rawOperation =
    typeof source.operation === 'string'
      ? source.operation
      : typeof source.command === 'string'
        ? source.command
        : null;

  if (!rawOperation) {
    return null;
  }

  const normalizedInputOperation = rawOperation.trim().toLowerCase();
  const canonicalOperation = toCanonicalObsidianOperation(normalizedInputOperation);
  if (!canonicalOperation) {
    return null;
  }

  const explicitArgs = parseArgRecord(source.args);
  if (source.args !== undefined && explicitArgs === null) {
    return null;
  }

  const compatibilityNotes: string[] = [];
  if (normalizedInputOperation !== canonicalOperation) {
    compatibilityNotes.push(
      `ℹ️ Compatibility: operation '${normalizedInputOperation}' maps to canonical command '${canonicalOperation}'.`
    );
  }

  const topLevelArgs = extractTopLevelArgs(source);
  const args: Record<string, ObsidianArgValue> = {
    ...topLevelArgs,
    ...(explicitArgs ?? {}),
  };

  if (typeof source.notePath === 'string' && args.path === undefined) {
    args.path = source.notePath;
    compatibilityNotes.push("ℹ️ Compatibility: legacy 'notePath' was mapped to args.path.");
  }

  if (typeof source.query === 'string' && args.query === undefined) {
    args.query = source.query;
    compatibilityNotes.push("ℹ️ Compatibility: legacy 'query' was mapped to args.query.");
  }

  if (typeof source.content === 'string' && args.content === undefined) {
    args.content = source.content;
    compatibilityNotes.push("ℹ️ Compatibility: legacy 'content' was mapped to args.content.");
  }

  if (typeof source.limit === 'number' && Number.isFinite(source.limit) && args.limit === undefined) {
    args.limit = source.limit;
    compatibilityNotes.push("ℹ️ Compatibility: legacy 'limit' was mapped to args.limit.");
  } else if (typeof source.limit === 'string' && source.limit.trim() !== '' && args.limit === undefined) {
    const parsedLimit = Number(source.limit);
    if (Number.isFinite(parsedLimit)) {
      args.limit = parsedLimit;
      compatibilityNotes.push("ℹ️ Compatibility: legacy string 'limit' was mapped to numeric args.limit.");
    }
  }

  if (normalizedInputOperation === 'list' && args.limit !== undefined) {
    compatibilityNotes.push(
      "ℹ️ Compatibility: 'limit' is currently ignored when legacy operation 'list' maps to 'files'."
    );
    delete args.limit;
  }

  const request: ObsidianCommandRequest = {
    operation: canonicalOperation,
    ...(Object.keys(args).length ? { args } : {}),
  };

  return {
    request,
    compatibilityNotes,
  };
}

function extractTopLevelArgs(source: Record<string, unknown>): Record<string, ObsidianArgValue> {
  const args: Record<string, ObsidianArgValue> = {};

  for (const [key, value] of Object.entries(source)) {
    if (RESERVED_PARAMETER_KEYS.has(key)) {
      continue;
    }

    if (isObsidianArgValue(value)) {
      args[key] = value;
    }
  }

  return args;
}

function parseArgRecord(value: unknown): Record<string, ObsidianArgValue> | null {
  if (value === undefined) {
    return {};
  }

  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }

  const parsed: Record<string, ObsidianArgValue> = {};
  for (const [key, argValue] of Object.entries(value)) {
    if (!isObsidianArgValue(argValue)) {
      return null;
    }
    parsed[key] = argValue;
  }

  return parsed;
}

function isObsidianArgValue(value: unknown): value is ObsidianArgValue {
  if (
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean'
  ) {
    return true;
  }

  if (!Array.isArray(value)) {
    return false;
  }

  return value.every(
    (item) => typeof item === 'string' || typeof item === 'number' || typeof item === 'boolean'
  );
}

export default obsidianRunAction;
