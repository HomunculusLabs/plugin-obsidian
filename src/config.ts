import path from 'node:path';
import { z } from 'zod';
import {
  OBSIDIAN_CANONICAL_OPERATIONS,
  type CanonicalObsidianOperation,
  type NormalizedObsidianConfig,
  toCanonicalObsidianOperation,
} from './types.ts';

const defaultAllowedOperations: CanonicalObsidianOperation[] = [
  ...OBSIDIAN_CANONICAL_OPERATIONS,
];
const truthyValues = new Set(['1', 'true', 'yes', 'on']);

const booleanish = z
  .union([
    z.boolean(),
    z.string().transform((value) => truthyValues.has(value.trim().toLowerCase())),
  ])
  .default(false);

const allowedOperationSchema = z.preprocess((value) => {
  const rawValues =
    Array.isArray(value)
      ? value
      : typeof value === 'string'
        ? value
            .split(',')
            .map((item) => item.trim().toLowerCase())
            .filter(Boolean)
        : defaultAllowedOperations;

  return rawValues
    .map((item) =>
      typeof item === 'string' ? toCanonicalObsidianOperation(item) ?? item : item
    )
    .filter(Boolean);
}, z.array(z.enum(OBSIDIAN_CANONICAL_OPERATIONS)).min(1));

export const obsidianConfigSchema = z
  .object({
    OBSIDIAN_CLI_PATH: z.string().min(1).optional(),
    OBSIDAN_CLI_PATH: z.string().min(1).optional(),
    OBSIDIAN_VAULT_PATH: z.string().min(1).optional(),
    OBSIDAN_VAULT_PATH: z.string().min(1).optional(),
    OBSIDIAN_ALLOWED_COMMANDS: allowedOperationSchema.optional(),
    OBSIDIAN_ALLOWED_OPERATIONS: allowedOperationSchema.optional(),
    OBSIDIAN_ENABLE_WRITES: booleanish,
    OBSIDIAN_TIMEOUT_MS: z.coerce.number().int().min(1_000).max(120_000).default(15_000),
    OBSIDIAN_MAX_OUTPUT_CHARS: z.coerce
      .number()
      .int()
      .min(200)
      .max(200_000)
      .default(12_000),
    OBSIDIAN_CLI_PROFILE: z.enum(['default-v1']).default('default-v1'),
  })
  .refine((data) => Boolean(data.OBSIDIAN_VAULT_PATH ?? data.OBSIDAN_VAULT_PATH), {
    message: 'OBSIDIAN_VAULT_PATH is required',
    path: ['OBSIDIAN_VAULT_PATH'],
  });

export function loadConfig(raw: Record<string, string | undefined>): NormalizedObsidianConfig {
  const parsed = obsidianConfigSchema.parse(raw);
  const rawCliPath = parsed.OBSIDIAN_CLI_PATH ?? parsed.OBSIDAN_CLI_PATH ?? 'obsidian';
  const cliPath =
    rawCliPath.includes('/') || rawCliPath.includes('\\')
      ? path.resolve(rawCliPath)
      : rawCliPath;
  const vaultPath = parsed.OBSIDIAN_VAULT_PATH ?? parsed.OBSIDAN_VAULT_PATH;

  if (!vaultPath) {
    throw new Error('OBSIDIAN_VAULT_PATH is required');
  }

  const allowedOperationList =
    parsed.OBSIDIAN_ALLOWED_COMMANDS ??
    parsed.OBSIDIAN_ALLOWED_OPERATIONS ??
    defaultAllowedOperations;

  // Deduplicate while preserving order.
  const allowedOperations = Array.from(new Set(allowedOperationList));

  return {
    cliPath,
    vaultPath: path.resolve(vaultPath),
    allowedOperations,
    enableWrites: Boolean(parsed.OBSIDIAN_ENABLE_WRITES),
    timeoutMs: parsed.OBSIDIAN_TIMEOUT_MS,
    maxOutputChars: parsed.OBSIDIAN_MAX_OUTPUT_CHARS,
    cliProfile: parsed.OBSIDIAN_CLI_PROFILE,
  };
}

let pendingConfig: NormalizedObsidianConfig | null = null;

export function setPendingConfig(cfg: NormalizedObsidianConfig): void {
  pendingConfig = cfg;
}

export function getPendingConfig(): NormalizedObsidianConfig | null {
  return pendingConfig;
}
