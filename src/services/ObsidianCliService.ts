import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { Service, logger, type IAgentRuntime } from '@elizaos/core';
import { getPendingConfig } from '../config.ts';
import {
  OBSIDIAN_OPERATION_ARGUMENT_KEYS,
  OBSIDIAN_OPERATION_PATH_ARGUMENTS,
  OBSIDIAN_WRITE_OPERATIONS,
  type CanonicalObsidianOperation,
  type NormalizedObsidianConfig,
  type ObsidianArgScalar,
  type ObsidianArgValue,
  type ObsidianCommandRequest,
  type ObsidianCommandResult,
  type ObsidianStatus,
  toCanonicalObsidianOperation,
} from '../types.ts';

const execFileAsync = promisify(execFile);

interface ObsidianCliExecResult {
  stdout: string;
  stderr: string;
}

export type ObsidianCliExecutor = (
  command: string,
  args: string[],
  options: {
    timeoutMs: number;
    maxOutputChars: number;
    cwd: string;
  }
) => Promise<ObsidianCliExecResult>;

const MIXED_WRITE_ARGUMENT_FLAGS: Partial<
  Record<CanonicalObsidianOperation, readonly string[]>
> = {
  folder: ['create'],
  'daily:path': ['create'],
};

const executeObsidianCli: ObsidianCliExecutor = async (
  command,
  args,
  options
): Promise<ObsidianCliExecResult> => {
  const maxBuffer = Math.max(options.maxOutputChars * 4, 1_024);
  const result = await execFileAsync(command, args, {
    timeout: options.timeoutMs,
    maxBuffer,
    windowsHide: true,
    cwd: options.cwd,
  });

  return {
    stdout: String(result.stdout ?? ''),
    stderr: String(result.stderr ?? ''),
  };
};

export class ObsidianCliService extends Service {
  static override serviceType = 'obsidian';

  override capabilityDescription =
    'Provides safe, structured access to the full Obsidian CLI command surface using key=value arguments.';

  private cfg: NormalizedObsidianConfig | null = null;
  private runLock: Promise<void> = Promise.resolve();
  private lastError: string | null = null;
  private lastRunAt: number | null = null;
  private executor: ObsidianCliExecutor;

  constructor(runtime: IAgentRuntime, executor: ObsidianCliExecutor = executeObsidianCli) {
    super(runtime);
    this.executor = executor;
  }

  static override async start(runtime: IAgentRuntime): Promise<Service> {
    logger.info('Obsidian: starting ObsidianCliService');
    const service = new ObsidianCliService(runtime);

    const cfg = getPendingConfig();
    if (cfg) {
      service.configure(cfg);
    } else {
      logger.warn(
        'Obsidian: no config available at service start — configure() must be called before use'
      );
    }

    return service;
  }

  static override async stop(runtime: IAgentRuntime): Promise<void> {
    logger.info('Obsidian: stopping ObsidianCliService');
    const service = runtime.getService(ObsidianCliService.serviceType);
    if (service && 'stop' in service && typeof service.stop === 'function') {
      await service.stop();
    }
  }

  override async stop(): Promise<void> {
    logger.info('Obsidian: ObsidianCliService stopped');
  }

  configure(cfg: NormalizedObsidianConfig): void {
    this.cfg = cfg;
  }

  setExecutorForTests(executor: ObsidianCliExecutor): void {
    this.executor = executor;
  }

  getStatus(): ObsidianStatus {
    return {
      ready: Boolean(this.cfg),
      cliPath: this.cfg?.cliPath ?? '(not configured)',
      vaultPath: this.cfg?.vaultPath ?? '(not configured)',
      writesEnabled: Boolean(this.cfg?.enableWrites),
      allowedOperations: this.cfg?.allowedOperations ?? [],
      ...(this.lastError ? { lastError: this.lastError } : {}),
      ...(this.lastRunAt ? { lastRunAt: this.lastRunAt } : {}),
    };
  }

  async run(_roomId: string, request: ObsidianCommandRequest): Promise<ObsidianCommandResult> {
    return this.withLock(async () => {
      if (!this.cfg) {
        const error = 'Obsidian CLI service is not configured.';
        this.lastError = error;
        return {
          status: 'failed',
          operation: 'help',
          output: '',
          error,
        };
      }

      const operation = toCanonicalObsidianOperation(request.operation);
      if (!operation) {
        const error = `Unknown Obsidian operation '${request.operation}'.`;
        this.lastError = error;
        return {
          status: 'failed',
          operation: 'help',
          output: '',
          error,
        };
      }

      try {
        const mergedArgs = this.mergeRequestArgs(operation, request);
        this.assertOperationAllowed(operation, mergedArgs);
        const args = await this.buildArgs(operation, mergedArgs);
        const { stdout, stderr } = await this.executor(this.cfg.cliPath, args, {
          timeoutMs: this.cfg.timeoutMs,
          maxOutputChars: this.cfg.maxOutputChars,
          cwd: this.cfg.vaultPath,
        });

        const combinedOutput = [stdout, stderr].filter(Boolean).join('\n').trim();
        const { output, truncated } = truncateOutput(
          combinedOutput,
          this.cfg.maxOutputChars
        );

        this.lastError = null;
        this.lastRunAt = Date.now();

        return {
          status: 'completed',
          operation,
          output,
          truncated,
        };
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        this.lastError = message;
        logger.warn(`Obsidian command failed: ${message}`);

        return {
          status: 'failed',
          operation,
          output: '',
          error: message,
        };
      }
    });
  }

  private async withLock<T>(fn: () => Promise<T>): Promise<T> {
    const previous = this.runLock;
    let release!: () => void;
    this.runLock = new Promise<void>((resolve) => {
      release = resolve;
    });

    await previous;

    try {
      return await fn();
    } finally {
      release();
    }
  }

  private assertOperationAllowed(
    operation: CanonicalObsidianOperation,
    args: Record<string, ObsidianArgValue>
  ): void {
    if (!this.cfg) {
      throw new Error('Obsidian CLI service is not configured.');
    }

    if (!this.cfg.allowedOperations.includes(operation)) {
      throw new Error(`Operation '${operation}' is not enabled.`);
    }

    const hasOperationLevelWriteRisk = OBSIDIAN_WRITE_OPERATIONS.has(operation);
    const hasArgumentLevelWriteRisk = this.hasWriteRiskFromArguments(operation, args);

    if ((hasOperationLevelWriteRisk || hasArgumentLevelWriteRisk) && !this.cfg.enableWrites) {
      throw new Error('Write operations are disabled. Set OBSIDIAN_ENABLE_WRITES=true to allow them.');
    }
  }

  private async buildArgs(
    operation: CanonicalObsidianOperation,
    mergedArgs: Record<string, ObsidianArgValue>
  ): Promise<string[]> {
    this.assertSupportedArguments(operation, mergedArgs);

    const args: string[] = [];

    const vaultKey = Object.keys(mergedArgs).find((key) => key.toLowerCase() === 'vault');
    if (vaultKey !== undefined) {
      throw new Error(
        "'vault' override is not allowed. This plugin is scoped to the configured vault path."
      );
    }

    const copyKey = Object.keys(mergedArgs).find((key) => key.toLowerCase() === 'copy');
    const copyFlag = copyKey ? mergedArgs[copyKey] : undefined;
    if (copyFlag !== undefined && typeof copyFlag !== 'boolean') {
      throw new Error("'copy' must be a boolean when provided.");
    }

    args.push(operation);

    for (const [key, value] of Object.entries(mergedArgs)) {
      const normalizedKey = key.toLowerCase();
      if (normalizedKey === 'vault' || normalizedKey === 'copy') {
        continue;
      }

      args.push(...(await this.encodeArg(operation, key, value)));
    }

    if (copyFlag === true) {
      args.push('--copy');
    }

    return args;
  }

  private mergeRequestArgs(
    operation: CanonicalObsidianOperation,
    request: ObsidianCommandRequest
  ): Record<string, ObsidianArgValue> {
    const merged: Record<string, ObsidianArgValue> = {
      ...(request.args ?? {}),
    };

    if (typeof request.notePath === 'string' && merged.path === undefined) {
      merged.path = request.notePath;
    }

    if (typeof request.query === 'string' && merged.query === undefined) {
      merged.query = request.query;
    }

    if (typeof request.content === 'string' && merged.content === undefined) {
      merged.content = request.content;
    }

    if (typeof request.limit === 'number' && merged.limit === undefined) {
      merged.limit = request.limit;
    }

    if (request.operation.trim().toLowerCase() === 'list' && merged.limit !== undefined) {
      delete merged.limit;
    }

    if (operation === 'search' && merged.query === undefined) {
      throw new Error("'query' is required for this operation.");
    }

    if ((operation === 'read' || operation === 'create' || operation === 'append') && merged.path === undefined) {
      throw new Error("'path' is required for this operation.");
    }

    if ((operation === 'create' || operation === 'append') && merged.content === undefined) {
      throw new Error("'content' is required for this operation.");
    }

    return merged;
  }

  private hasWriteRiskFromArguments(
    operation: CanonicalObsidianOperation,
    args: Record<string, ObsidianArgValue>
  ): boolean {
    const mutatingFlags = MIXED_WRITE_ARGUMENT_FLAGS[operation] ?? [];

    return mutatingFlags.some((flag) => isTruthyArgValue(args[flag]));
  }

  private assertSupportedArguments(
    operation: CanonicalObsidianOperation,
    args: Record<string, ObsidianArgValue>
  ): void {
    const supportedKeys = new Set(
      OBSIDIAN_OPERATION_ARGUMENT_KEYS[operation].map((key) => key.toLowerCase())
    );
    supportedKeys.add('copy');
    supportedKeys.add('vault');

    for (const key of Object.keys(args)) {
      if (!supportedKeys.has(key.toLowerCase())) {
        throw new Error(`Argument '${key}' is not supported for operation '${operation}'.`);
      }
    }
  }

  private async encodeArg(
    operation: CanonicalObsidianOperation,
    key: string,
    value: ObsidianArgValue
  ): Promise<string[]> {
    assertSafeArgKey(key);

    if (Array.isArray(value)) {
      const encoded: string[] = [];
      for (const item of value) {
        encoded.push(...(await this.encodeScalarArg(operation, key, item)));
      }
      return encoded;
    }

    return this.encodeScalarArg(operation, key, value);
  }

  private async encodeScalarArg(
    operation: CanonicalObsidianOperation,
    key: string,
    value: ObsidianArgScalar
  ): Promise<string[]> {
    if (typeof value === 'boolean') {
      return value ? [key] : [];
    }

    if (typeof value === 'number') {
      if (!Number.isFinite(value)) {
        throw new Error(`'${key}' must be a finite number.`);
      }

      return [`${key}=${value}`];
    }

    const normalizedValue = isPathArgForOperation(operation, key)
      ? await this.normalizePathArg(value, key)
      : normalizeStringArg(value, key);

    return [`${key}=${normalizedValue}`];
  }

  private async normalizePathArg(rawPath: string, fieldName: string): Promise<string> {
    if (!this.cfg) {
      throw new Error('Obsidian CLI service is not configured.');
    }

    const candidate = normalizeStringArg(rawPath, fieldName).trim();
    if (!candidate) {
      throw new Error(`'${fieldName}' cannot be empty.`);
    }

    if (path.isAbsolute(candidate)) {
      throw new Error(`'${fieldName}' must be relative to the configured vault path.`);
    }

    const configuredVaultPath = this.cfg.vaultPath;
    const realVaultPath = await fs.realpath(configuredVaultPath).catch(() => {
      throw new Error('Configured vault path is not accessible.');
    });

    const resolvedCandidatePath = path.resolve(configuredVaultPath, candidate);
    if (!isPathInside(configuredVaultPath, resolvedCandidatePath)) {
      throw new Error(`'${fieldName}' must stay inside the configured vault path.`);
    }

    const realNearestExistingPath = await resolveNearestExistingRealPath(
      resolvedCandidatePath,
      configuredVaultPath
    );

    if (!isPathInside(realVaultPath, realNearestExistingPath)) {
      throw new Error(`'${fieldName}' resolves outside of the configured vault path.`);
    }

    return path.relative(configuredVaultPath, resolvedCandidatePath).replace(/\\/g, '/');
  }
}

function isTruthyArgValue(value: ObsidianArgValue | undefined): boolean {
  if (value === undefined) {
    return false;
  }

  if (Array.isArray(value)) {
    return value.some((item) => isTruthyArgValue(item));
  }

  if (typeof value === 'boolean') {
    return value;
  }

  if (typeof value === 'number') {
    return value !== 0;
  }

  const normalized = value.trim().toLowerCase();
  return normalized === '1' || normalized === 'true' || normalized === 'yes' || normalized === 'on';
}

function normalizeStringArg(value: string, fieldName: string): string {
  if (value.includes('\0')) {
    throw new Error(`'${fieldName}' cannot contain null bytes.`);
  }

  return value;
}

function assertSafeArgKey(key: string): void {
  if (!/^[A-Za-z][A-Za-z0-9:_-]*$/.test(key)) {
    throw new Error(`Invalid argument key '${key}'.`);
  }
}

function isPathArgForOperation(
  operation: CanonicalObsidianOperation,
  key: string
): boolean {
  const operationPathArgs = OBSIDIAN_OPERATION_PATH_ARGUMENTS[operation] ?? [];
  const normalizedKey = key.toLowerCase();

  return operationPathArgs.some((arg) => arg.toLowerCase() === normalizedKey);
}

async function resolveNearestExistingRealPath(
  candidatePath: string,
  vaultPath: string
): Promise<string> {
  let current = candidatePath;

  while (true) {
    try {
      return await fs.realpath(current);
    } catch {
      const parent = path.dirname(current);

      if (parent === current || !isPathInside(vaultPath, parent)) {
        throw new Error('Path is not accessible.');
      }

      current = parent;
    }
  }
}

function isPathInside(basePath: string, candidatePath: string): boolean {
  const relative = path.relative(basePath, candidatePath);
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
}

function truncateOutput(
  output: string,
  maxOutputChars: number
): { output: string; truncated: boolean } {
  if (output.length <= maxOutputChars) {
    return { output, truncated: false };
  }

  const suffix = '\n…[truncated]';
  const head = output.slice(0, Math.max(0, maxOutputChars - suffix.length));
  return {
    output: `${head}${suffix}`,
    truncated: true,
  };
}
