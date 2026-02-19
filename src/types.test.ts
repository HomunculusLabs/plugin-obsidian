import { describe, expect, it } from 'bun:test';
import {
  OBSIDIAN_CANONICAL_OPERATIONS,
  OBSIDIAN_OPERATION_ARGUMENT_KEYS,
  OBSIDIAN_OPERATION_PATH_ARGUMENTS,
  OBSIDIAN_OPERATION_ALIASES,
  toCanonicalObsidianOperation,
} from './types.ts';

describe('obsidian command metadata invariants', () => {
  it('has argument metadata for every canonical operation', () => {
    const metadataOperations = Object.keys(OBSIDIAN_OPERATION_ARGUMENT_KEYS);
    expect(metadataOperations.length).toBe(OBSIDIAN_CANONICAL_OPERATIONS.length);

    for (const operation of OBSIDIAN_CANONICAL_OPERATIONS) {
      expect(operation in OBSIDIAN_OPERATION_ARGUMENT_KEYS).toBe(true);
    }
  });

  it('has path metadata for every canonical operation and keeps it as a subset of args', () => {
    for (const operation of OBSIDIAN_CANONICAL_OPERATIONS) {
      const argKeys = OBSIDIAN_OPERATION_ARGUMENT_KEYS[operation];
      const pathKeys = OBSIDIAN_OPERATION_PATH_ARGUMENTS[operation];

      expect(Array.isArray(pathKeys)).toBe(true);
      for (const pathKey of pathKeys) {
        expect(argKeys).toContain(pathKey);
      }
    }
  });

  it('resolves aliases and canonical operations correctly', () => {
    for (const operation of OBSIDIAN_CANONICAL_OPERATIONS) {
      expect(toCanonicalObsidianOperation(operation)).toBe(operation);
    }

    for (const [alias, canonical] of Object.entries(OBSIDIAN_OPERATION_ALIASES)) {
      expect(toCanonicalObsidianOperation(alias)).toBe(canonical);
    }
  });
});
