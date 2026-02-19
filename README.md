# @elizaos/plugin-obsidian

Obsidian CLI integration plugin for ElizaOS.

This plugin now targets **full command-surface parity** with the official Obsidian CLI and keeps runtime guardrails (allowlist, write gating, timeout, output limits, path safety checks, and no shell interpolation).

## Request format

Preferred:

```json
{
  "operation": "tasks",
  "args": {
    "folder": "Daily",
    "open": true,
    "limit": 20
  }
}
```

- `operation`: any supported Obsidian CLI command (for example `search`, `tasks`, `property:set`, `sync:status`, `theme:set`, `workspace:save`, etc.)
- `args`: key/value arguments and boolean flags (validated against each command’s supported argument keys)

Compatibility aliases are supported:
- `list` → `files`
- `dev:open` → `devtools`

Legacy top-level fields (`notePath`, `query`, `content`, `limit`) are still accepted and mapped into `args`.

## CLI behavior

- Commands are executed with `cwd` set to `OBSIDIAN_VAULT_PATH`
- `args.vault` is intentionally rejected to preserve vault boundary safety
- Optional `args.copy=true` emits global `--copy`

## Allowlist configuration

- `OBSIDIAN_ALLOWED_COMMANDS` (preferred)
- `OBSIDIAN_ALLOWED_OPERATIONS` (legacy alias)

If neither is provided, the plugin allows the full command catalog and relies on write gating (`OBSIDIAN_ENABLE_WRITES`) for mutating operations.
