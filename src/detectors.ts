import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  HumanContext,
  ProjectInfo,
  ProjectType,
  PROJECT_TYPE_PRECEDENCE,
  ScoreCard,
} from './types';

/** Files whose presence marks a directory as a project root. */
export const PROJECT_MARKERS: string[] = [
  'package.json',
  'pyproject.toml',
  'requirements.txt',
  'Pipfile',
  'setup.py',
  'composer.json',
  'Gemfile',
  'go.mod',
  'Cargo.toml',
  'Dockerfile',
  'docker-compose.yml',
  'docker-compose.yaml',
  'index.html',
];

const NEXT_CONFIGS = ['next.config.js', 'next.config.mjs', 'next.config.ts'];

function exists(dir: string, name: string): boolean {
  try {
    return fs.existsSync(path.join(dir, name));
  } catch {
    return false;
  }
}

function readJsonSafe(file: string): Record<string, unknown> | null {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

export interface PackageJsonFacts {
  scripts: string[];
  dependencies: string[];
  hasDep: (name: string) => boolean;
}

export function readPackageJson(dir: string): PackageJsonFacts | null {
  const pkg = readJsonSafe(path.join(dir, 'package.json'));
  if (!pkg) return null;
  const deps = {
    ...((pkg.dependencies as Record<string, string>) ?? {}),
    ...((pkg.devDependencies as Record<string, string>) ?? {}),
  };
  const depNames = Object.keys(deps);
  return {
    scripts: Object.keys((pkg.scripts as Record<string, string>) ?? {}),
    dependencies: depNames,
    hasDep: (name: string) => depNames.includes(name),
  };
}

/** Determine every applicable project type; primary = highest precedence. */
export function detectTypes(
  dir: string,
  pkg: PackageJsonFacts | null
): { types: ProjectType[]; primaryType: ProjectType; markers: string[] } {
  const types = new Set<ProjectType>();
  const markers: string[] = [];
  for (const m of PROJECT_MARKERS) if (exists(dir, m)) markers.push(m);

  if (pkg) {
    types.add('node');
    if (pkg.hasDep('next') || NEXT_CONFIGS.some((f) => exists(dir, f))) types.add('nextjs');
    if (pkg.hasDep('react') || pkg.hasDep('react-dom')) types.add('react');
  }
  if (exists(dir, 'tsconfig.json')) types.add('typescript');

  if (
    exists(dir, 'pyproject.toml') ||
    exists(dir, 'requirements.txt') ||
    exists(dir, 'Pipfile') ||
    exists(dir, 'setup.py')
  ) {
    types.add('python');
  }

  if (exists(dir, 'composer.json')) {
    types.add('php');
    const composer = readJsonSafe(path.join(dir, 'composer.json'));
    const require = (composer?.require as Record<string, string>) ?? {};
    if (exists(dir, 'artisan') || 'laravel/framework' in require) types.add('laravel');
  }

  if (exists(dir, 'Gemfile')) types.add('ruby');
  if (exists(dir, 'go.mod')) types.add('go');
  if (exists(dir, 'Cargo.toml')) types.add('rust');
  if (
    exists(dir, 'Dockerfile') ||
    exists(dir, 'docker-compose.yml') ||
    exists(dir, 'docker-compose.yaml')
  ) {
    types.add('docker');
  }
  if (types.size === 0 && exists(dir, 'index.html')) types.add('html');
  if (types.size === 0) types.add('unknown');

  const primaryType =
    PROJECT_TYPE_PRECEDENCE.find((t) => types.has(t)) ?? 'unknown';
  return { types: [...types], primaryType, markers };
}

/** Spot traces of AI coding tools so audits can reference their conventions. */
export function detectAiTools(dir: string): string[] {
  const tools = new Set<string>();
  if (exists(dir, 'CLAUDE.md') || exists(dir, '.claude')) tools.add('Claude Code');
  if (exists(dir, '.cursorrules') || exists(dir, '.cursor')) tools.add('Cursor');
  if (exists(dir, 'AGENTS.md') || exists(dir, 'codex.md')) tools.add('Codex');
  if (exists(dir, path.join('.github', 'copilot-instructions.md'))) tools.add('GitHub Copilot');
  if (exists(dir, '.aider.conf.yml') || exists(dir, '.aider.chat.history.md')) tools.add('Aider');
  if (exists(dir, '.windsurfrules')) tools.add('Windsurf');
  return [...tools];
}

const ENV_FILE_NAMES = [
  '.env',
  '.env.local',
  '.env.development',
  '.env.production',
  '.env.staging',
];

/** File names that suggest credentials. Contents are never read. */
const SECRET_FILE_PATTERNS: RegExp[] = [
  /\.pem$/i,
  /\.p12$/i,
  /\.pfx$/i,
  /^id_rsa/,
  /^id_ed25519/,
  /credentials.*\.json$/i,
  /service[-_]?account.*\.json$/i,
  /secrets?\.(json|ya?ml|toml)$/i,
  /\.keystore$/i,
];

export function detectEnvFiles(dir: string): string[] {
  return ENV_FILE_NAMES.filter((n) => exists(dir, n));
}

export function looksLikeSecretFile(name: string): boolean {
  return SECRET_FILE_PATTERNS.some((re) => re.test(name));
}

/** null if there is no .gitignore to inspect. */
export function gitignoreCoversEnv(dir: string): boolean | null {
  const file = path.join(dir, '.gitignore');
  if (!fs.existsSync(file)) return null;
  try {
    const body = fs.readFileSync(file, 'utf8');
    return /^\s*\*?\.env/m.test(body);
  } catch {
    return null;
  }
}

const clamp5 = (n: number) => Math.max(0, Math.min(5, n));

/**
 * Heuristic 0–5 scores for the dimensions that can be inferred from disk,
 * plus a weighted 0–100 composite. Human-only dimensions default to a
 * neutral 2.5 until HUMAN_CONTEXT.md supplies real values.
 */
export function scoreProject(
  p: Omit<ProjectInfo, 'scores'>,
  human: HumanContext | null
): ScoreCard {
  const maturity = clamp5(
    (p.hasReadme ? 1 : 0) +
      (p.hasTests ? 1 : 0) +
      (p.hasLockfile ? 1 : 0) +
      (p.hasCI ? 1 : 0) +
      (p.hasGit ? 1 : 0)
  );

  const stale = p.daysSinceModified !== null && p.daysSinceModified > 180;
  const technicalDebtRisk = clamp5(
    1 +
      (p.hasTests ? 0 : 1) +
      (p.hasLockfile ? 0 : 1) +
      (p.hasReadme ? 0 : 1) +
      (stale ? 1 : 0) +
      (p.fileCount > 2000 ? 1 : 0)
  );

  let securitySecretsRisk = 0;
  if (p.envFiles.length > 0) {
    securitySecretsRisk += p.gitignoreCoversEnv === false ? 3 : 1;
  }
  if (p.secretHits.length > 0) securitySecretsRisk += 2;
  if (!p.hasGit && p.envFiles.length > 0) securitySecretsRisk += 1;
  securitySecretsRisk = clamp5(securitySecretsRisk);

  const automationOpportunity = clamp5(
    1 + (p.hasCI ? 0 : 2) + (p.hasTests ? 0 : 1) + (p.scripts.length < 3 ? 1 : 0)
  );

  const easeOfImprovement = clamp5(
    (p.fileCount < 400 ? 2 : p.fileCount < 1500 ? 1 : 0) +
      (p.hasTests ? 1 : 0) +
      (p.hasReadme ? 1 : 0) +
      (p.types.includes('typescript') || p.types.includes('go') || p.types.includes('rust')
        ? 1
        : 0)
  );

  const aiExecutionReadiness = clamp5(
    (p.hasGit ? 1 : 0) +
      (p.hasReadme ? 1 : 0) +
      (p.hasTests ? 1 : 0) +
      (p.aiTools.length > 0 ? 1 : 0) +
      (p.types.includes('typescript') || p.types.includes('python') ? 1 : 0)
  );

  const businessImportance = human?.businessImportance ?? null;
  const revenuePotential = human?.revenuePotential ?? null;
  const b = businessImportance ?? 2.5;
  const r = revenuePotential ?? 2.5;

  // Weighted composite. Risk dimensions ADD to priority: risky projects
  // deserve attention sooner, not later.
  const priority =
    ((b / 5) * 0.2 +
      (r / 5) * 0.15 +
      (securitySecretsRisk / 5) * 0.15 +
      (technicalDebtRisk / 5) * 0.1 +
      (automationOpportunity / 5) * 0.1 +
      (easeOfImprovement / 5) * 0.1 +
      (aiExecutionReadiness / 5) * 0.1 +
      (maturity / 5) * 0.1) *
    100;

  return {
    businessImportance,
    implementationMaturity: maturity,
    technicalDebtRisk,
    securitySecretsRisk,
    automationOpportunity,
    revenuePotential,
    easeOfImprovement,
    aiExecutionReadiness,
    priority: Math.round(priority),
    humanInputApplied: human !== null && (businessImportance !== null || revenuePotential !== null),
  };
}
