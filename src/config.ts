import * as fs from 'node:fs';
import * as path from 'node:path';
import * as os from 'node:os';
import { OrchestratorConfig } from './types';

export const CONFIG_FILENAME = 'orchestrator.config.json';

/**
 * Directories that are never descended into. These are either generated,
 * vendored, huge, or simply not source code.
 */
export const DEFAULT_IGNORES: string[] = [
  'node_modules',
  '.git',
  'dist',
  'build',
  'out',
  '.next',
  '.nuxt',
  '.output',
  '.turbo',
  '.cache',
  'vendor',
  '__pycache__',
  '.venv',
  'venv',
  'env',
  '.env', // a directory named .env (the file is handled separately)
  'target',
  'coverage',
  '.pytest_cache',
  '.mypy_cache',
  '.ruff_cache',
  'Pods',
  'DerivedData',
  '.gradle',
  '.idea',
  '.vscode',
  'tmp',
  'temp',
  'logs',
  // large binary/media folders commonly found on personal machines
  'assets-raw',
  'media',
  'videos',
  'recordings',
  'Library',
  'Applications',
  'Movies',
  'Music',
  'Pictures',
];

export const DEFAULT_CONFIG: OrchestratorConfig = {
  roots: [path.join(os.homedir(), 'Projects'), path.join(os.homedir(), 'Developer')],
  out: './audits',
  maxDepth: 4,
  ignore: [],
  topN: 10,
  maxFilesPerProject: 8000,
};

/** Expand a leading ~ to the user's home directory. */
export function expandPath(p: string): string {
  if (p === '~') return os.homedir();
  if (p.startsWith('~/')) return path.join(os.homedir(), p.slice(2));
  return path.resolve(p);
}

/**
 * Load orchestrator.config.json from the current directory if present,
 * overlaying it on the defaults. A malformed config fails loudly rather
 * than silently scanning the wrong thing.
 */
export function loadConfig(cwd: string = process.cwd()): OrchestratorConfig {
  const file = path.join(cwd, CONFIG_FILENAME);
  if (!fs.existsSync(file)) return { ...DEFAULT_CONFIG };

  let raw: unknown;
  try {
    raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (err) {
    throw new Error(`Could not parse ${CONFIG_FILENAME}: ${(err as Error).message}`);
  }
  const cfg = raw as Partial<OrchestratorConfig>;
  return {
    roots: Array.isArray(cfg.roots) && cfg.roots.length > 0 ? cfg.roots : DEFAULT_CONFIG.roots,
    out: typeof cfg.out === 'string' ? cfg.out : DEFAULT_CONFIG.out,
    maxDepth: typeof cfg.maxDepth === 'number' ? cfg.maxDepth : DEFAULT_CONFIG.maxDepth,
    ignore: Array.isArray(cfg.ignore) ? cfg.ignore : [],
    topN: typeof cfg.topN === 'number' ? cfg.topN : DEFAULT_CONFIG.topN,
    maxFilesPerProject:
      typeof cfg.maxFilesPerProject === 'number'
        ? cfg.maxFilesPerProject
        : DEFAULT_CONFIG.maxFilesPerProject,
  };
}

/** Full ignore list: built-ins plus user additions. */
export function effectiveIgnores(cfg: OrchestratorConfig): Set<string> {
  return new Set([...DEFAULT_IGNORES, ...cfg.ignore]);
}

/** Write a starter config for `orchestrator init`. Refuses to overwrite. */
export function writeStarterConfig(cwd: string = process.cwd()): string {
  const file = path.join(cwd, CONFIG_FILENAME);
  if (fs.existsSync(file)) {
    throw new Error(`${CONFIG_FILENAME} already exists — edit it directly.`);
  }
  const starter = {
    roots: ['~/Projects', '~/Developer'],
    out: './audits',
    maxDepth: 4,
    ignore: [],
    topN: 10,
    maxFilesPerProject: 8000,
  };
  fs.writeFileSync(file, JSON.stringify(starter, null, 2) + '\n');
  return file;
}
