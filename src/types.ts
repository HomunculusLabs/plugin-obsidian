export const OBSIDIAN_CANONICAL_OPERATIONS = [
  'help',
  'version',
  'reload',
  'restart',

  'bases',
  'base:views',
  'base:create',
  'base:query',

  'bookmarks',
  'bookmark',

  'commands',
  'command',
  'hotkeys',
  'hotkey',

  'daily',
  'daily:path',
  'daily:read',
  'daily:append',
  'daily:prepend',

  'diff',
  'history',
  'history:list',
  'history:read',
  'history:restore',
  'history:open',

  'file',
  'files',
  'folder',
  'folders',
  'open',
  'create',
  'read',
  'append',
  'prepend',
  'move',
  'rename',
  'delete',

  'backlinks',
  'links',
  'unresolved',
  'orphans',
  'deadends',
  'outline',

  'plugins',
  'plugins:enabled',
  'plugins:restrict',
  'plugin',
  'plugin:enable',
  'plugin:disable',
  'plugin:install',
  'plugin:uninstall',
  'plugin:reload',

  'aliases',
  'properties',
  'property:set',
  'property:remove',
  'property:read',

  'publish:site',
  'publish:list',
  'publish:status',
  'publish:add',
  'publish:remove',
  'publish:open',

  'random',
  'random:read',

  'search',
  'search:context',
  'search:open',

  'sync',
  'sync:status',
  'sync:history',
  'sync:read',
  'sync:restore',
  'sync:open',
  'sync:deleted',

  'tags',
  'tag',

  'tasks',
  'task',

  'templates',
  'template:read',
  'template:insert',

  'themes',
  'theme',
  'theme:set',
  'theme:install',
  'theme:uninstall',

  'snippets',
  'snippets:enabled',
  'snippet:enable',
  'snippet:disable',

  'unique',

  'vault',
  'vaults',
  'vault:open',

  'web',

  'wordcount',

  'workspace',
  'workspaces',
  'workspace:save',
  'workspace:load',
  'workspace:delete',
  'tabs',
  'tab:open',
  'recents',

  'devtools',
  'dev:debug',
  'dev:cdp',
  'dev:errors',
  'dev:screenshot',
  'dev:console',
  'dev:css',
  'dev:dom',
  'dev:mobile',

  'eval',
] as const;

export type CanonicalObsidianOperation = (typeof OBSIDIAN_CANONICAL_OPERATIONS)[number];

export const OBSIDIAN_OPERATION_ALIAS_KEYS = ['list', 'dev:open'] as const;

export type ObsidianOperationAlias = (typeof OBSIDIAN_OPERATION_ALIAS_KEYS)[number];

export const OBSIDIAN_OPERATION_ALIASES: Record<
  ObsidianOperationAlias,
  CanonicalObsidianOperation
> = {
  list: 'files',
  'dev:open': 'devtools',
};

export const OBSIDIAN_OPERATIONS = [
  ...OBSIDIAN_CANONICAL_OPERATIONS,
  ...OBSIDIAN_OPERATION_ALIAS_KEYS,
] as const;

export type ObsidianOperation = (typeof OBSIDIAN_OPERATIONS)[number];

export function toCanonicalObsidianOperation(
  operation: string
): CanonicalObsidianOperation | null {
  const normalized = operation.trim().toLowerCase();

  if ((OBSIDIAN_CANONICAL_OPERATIONS as readonly string[]).includes(normalized)) {
    return normalized as CanonicalObsidianOperation;
  }

  if (normalized in OBSIDIAN_OPERATION_ALIASES) {
    return OBSIDIAN_OPERATION_ALIASES[
      normalized as keyof typeof OBSIDIAN_OPERATION_ALIASES
    ];
  }

  return null;
}

const PATH_ARGUMENT_NAMES = new Set(['path', 'folder', 'to', 'from', 'file']);

export const OBSIDIAN_OPERATION_ARGUMENT_KEYS = {
  help: ['command'],
  version: [],
  reload: [],
  restart: [],
  bases: [],
  'base:views': ['folder'],
  'base:create': ['folder', 'force'],
  'base:query': ['query', 'file', 'format', 'target'],
  bookmarks: [],
  bookmark: ['path'],
  commands: [],
  command: ['id', 'silent'],
  hotkeys: [],
  hotkey: ['id'],
  daily: ['offset', 'open', 'create'],
  'daily:path': ['path', 'offset', 'create'],
  'daily:read': ['path', 'offset'],
  'daily:append': ['path', 'content', 'offset'],
  'daily:prepend': ['path', 'content', 'offset'],
  diff: ['path', 'with', 'timestamp'],
  history: ['path', 'limit'],
  'history:list': ['path', 'from', 'to', 'limit', 'relative'],
  'history:read': ['path', 'timestamp'],
  'history:restore': ['path', 'timestamp'],
  'history:open': ['path', 'timestamp'],
  file: ['path', 'exists'],
  files: ['folder', 'recursive'],
  folder: ['path', 'exists', 'create'],
  folders: ['folder', 'recursive'],
  open: ['path', 'line', 'column', 'mode', 'newtab'],
  create: ['path', 'content', 'overwrite', 'open'],
  read: ['path', 'frontmatter'],
  append: ['path', 'content', 'create'],
  prepend: ['path', 'content', 'create'],
  move: ['path', 'to', 'overwrite'],
  rename: ['path', 'to', 'overwrite'],
  delete: ['path', 'force'],
  backlinks: ['path', 'limit'],
  links: ['path', 'limit'],
  unresolved: ['path', 'limit'],
  orphans: ['limit'],
  deadends: ['limit'],
  outline: ['path', 'depth'],
  plugins: ['name', 'enabled'],
  'plugins:enabled': [],
  'plugins:restrict': ['enabled'],
  plugin: ['id'],
  'plugin:enable': ['id'],
  'plugin:disable': ['id'],
  'plugin:install': ['id', 'folder'],
  'plugin:uninstall': ['id'],
  'plugin:reload': ['id'],
  aliases: ['path', 'index'],
  properties: ['name'],
  'property:set': ['path', 'name', 'value', 'index'],
  'property:remove': ['path', 'name', 'all'],
  'property:read': ['path', 'name', 'index'],
  'publish:site': [],
  'publish:list': ['path'],
  'publish:status': ['path'],
  'publish:add': ['path', 'all'],
  'publish:remove': ['path', 'all'],
  'publish:open': ['path'],
  random: ['folder', 'open'],
  'random:read': ['folder'],
  search: ['query', 'path', 'limit'],
  'search:context': ['query', 'path', 'lines', 'limit'],
  'search:open': ['query', 'path'],
  sync: ['on'],
  'sync:status': [],
  'sync:history': ['limit'],
  'sync:read': ['path', 'timestamp'],
  'sync:restore': ['path', 'timestamp'],
  'sync:open': ['path'],
  'sync:deleted': ['folder'],
  tags: ['name'],
  tag: ['name', 'path', 'limit'],
  tasks: ['path', 'folder', 'open', 'done', 'todo', 'limit'],
  task: ['path', 'done', 'toggle', 'line'],
  templates: ['name'],
  'template:read': ['path'],
  'template:insert': ['path', 'template', 'folder', 'append'],
  themes: ['name'],
  theme: ['name'],
  'theme:set': ['name'],
  'theme:install': ['name'],
  'theme:uninstall': ['name'],
  snippets: ['name', 'enabled'],
  'snippets:enabled': [],
  'snippet:enable': ['name'],
  'snippet:disable': ['name'],
  unique: ['path', 'folder'],
  vault: [],
  vaults: [],
  'vault:open': ['path'],
  web: ['url', 'newtab'],
  wordcount: ['path', 'selection'],
  workspace: ['name'],
  workspaces: [],
  'workspace:save': ['name', 'overwrite'],
  'workspace:load': ['name'],
  'workspace:delete': ['name'],
  tabs: ['pinned', 'closeable', 'search'],
  'tab:open': ['path', 'newtab', 'focus', 'mode'],
  recents: ['open'],
  devtools: [],
  'dev:debug': ['enabled'],
  'dev:cdp': ['enabled'],
  'dev:errors': ['clear'],
  'dev:screenshot': ['path', 'open'],
  'dev:console': ['limit', 'clear'],
  'dev:css': ['selector', 'computed'],
  'dev:dom': ['selector', 'html'],
  'dev:mobile': ['enabled'],
  eval: ['code'],
} as const satisfies Record<CanonicalObsidianOperation, readonly string[]>;

export const OBSIDIAN_OPERATION_PATH_ARGUMENTS = OBSIDIAN_CANONICAL_OPERATIONS.reduce(
  (acc, operation) => {
    acc[operation] = OBSIDIAN_OPERATION_ARGUMENT_KEYS[operation].filter((key) =>
      PATH_ARGUMENT_NAMES.has(key.toLowerCase())
    );
    return acc;
  },
  {} as Record<CanonicalObsidianOperation, readonly string[]>
);

export const OBSIDIAN_READ_ONLY_OPERATIONS = new Set<CanonicalObsidianOperation>([
  'help',
  'version',
  'bases',
  'base:views',
  'base:query',
  'bookmarks',
  'commands',
  'hotkeys',
  'hotkey',
  'daily:path',
  'daily:read',
  'diff',
  'history',
  'history:list',
  'history:read',
  'file',
  'files',
  'folder',
  'folders',
  'read',
  'backlinks',
  'links',
  'unresolved',
  'orphans',
  'deadends',
  'outline',
  'plugins',
  'plugins:enabled',
  'plugin',
  'aliases',
  'properties',
  'property:read',
  'publish:site',
  'publish:list',
  'publish:status',
  'random:read',
  'search',
  'search:context',
  'sync:status',
  'sync:history',
  'sync:read',
  'sync:deleted',
  'tags',
  'tag',
  'tasks',
  'templates',
  'template:read',
  'themes',
  'theme',
  'snippets',
  'snippets:enabled',
  'vault',
  'vaults',
  'wordcount',
  'workspace',
  'workspaces',
  'tabs',
  'recents',
  'dev:css',
  'dev:dom',
]);

export const OBSIDIAN_WRITE_OPERATIONS = new Set<CanonicalObsidianOperation>(
  OBSIDIAN_CANONICAL_OPERATIONS.filter(
    (operation) => !OBSIDIAN_READ_ONLY_OPERATIONS.has(operation)
  )
);

export type ObsidianCliProfile = 'default-v1';

export type ObsidianArgScalar = string | number | boolean;
export type ObsidianArgValue = ObsidianArgScalar | ObsidianArgScalar[];

export interface NormalizedObsidianConfig {
  cliPath: string;
  vaultPath: string;
  allowedOperations: CanonicalObsidianOperation[];
  enableWrites: boolean;
  timeoutMs: number;
  maxOutputChars: number;
  cliProfile: ObsidianCliProfile;
}

export interface ObsidianCommandRequest {
  operation: ObsidianOperation;
  args?: Record<string, ObsidianArgValue>;

  // Legacy compatibility fields (mapped into args by action/service helpers).
  notePath?: string;
  query?: string;
  content?: string;
  limit?: number;
}

export interface ObsidianCommandResult {
  status: 'completed' | 'failed';
  operation: CanonicalObsidianOperation;
  output: string;
  error?: string;
  truncated?: boolean;
}

export interface ObsidianStatus {
  ready: boolean;
  cliPath: string;
  vaultPath: string;
  writesEnabled: boolean;
  allowedOperations: CanonicalObsidianOperation[];
  lastError?: string;
  lastRunAt?: number;
}
