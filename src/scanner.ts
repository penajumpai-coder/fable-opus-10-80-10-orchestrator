import * as fs from 'node:fs';
import * as path from 'node:path';
import * as crypto from 'node:crypto';
import { effectiveIgnores, expandPath } from './config';
import {
  detectAiTools,
  detectEnvFiles,
  detectTypes,
  gitignoreCoversEnv,
  looksLikeSecretFile,
  PROJECT_MARKERS,
  readPackageJson,
  scoreProject,
} from './detectors';
import { OrchestratorConfig, ProjectInfo, ScanResult } from './types';

const LOCKFILES = [
  'package-lock.json',
  'yarn.lock',
  'pnpm-lock.yaml',
  'bun.lockb',
  'poetry.lock',
  'uv.lock',
  'Pipfile.lock',
  'composer.lock',
  'Gemfile.lock',
  'go.sum',
  'Cargo.lock',
];

const TEST_DIR_NAMES = new Set(['test', 'tests', '__tests__', 'spec', 'specs', 'e2e', 'cypress']);
const TEST_FILE_RE = /\.(test|spec)\.[cm]?[jt]sx?$|_test\.(go|py|rb|php)$|^test_.*\.py$/;

/**
 * Walk each root looking for project roots. Once a directory is identified
 * as a project, we do NOT descend further — nested tooling folders inside a
 * project are the project's own business. (Monorepo sub-packages therefore
 * appear as one project; see docs for the workaround.)
 */
export function scanRoots(rawRoots: string[], cfg: OrchestratorConfig): ScanResult {
  const ignores = effectiveIgnores(cfg);
  const errors: string[] = [];
  const projectDirs: string[] = [];

  const visit = (dir: string, depth: number) => {
    if (depth > cfg.maxDepth) return;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch (err) {
      errors.push(`${dir}: ${(err as Error).message}`);
      return;
    }
    const fileNames = new Set(entries.filter((e) => e.isFile()).map((e) => e.name));
    if (PROJECT_MARKERS.some((m) => fileNames.has(m))) {
      projectDirs.push(dir);
      return;
    }
    for (const e of entries) {
      if (!e.isDirectory() || e.isSymbolicLink()) continue;
      if (e.name.startsWith('.') || ignores.has(e.name)) continue;
      visit(path.join(dir, e.name), depth + 1);
    }
  };

  const scannedRoots: string[] = [];
  for (const raw of rawRoots) {
    const root = expandPath(raw);
    if (!fs.existsSync(root)) {
      errors.push(`${root}: does not exist (skipped)`);
      continue;
    }
    scannedRoots.push(root);
    visit(root, 0);
  }

  const projects = projectDirs.map((d) => analyzeProject(d, cfg));
  dedupeSlugs(projects);
  projects.sort((a, b) => b.scores.priority - a.scores.priority);

  return { scannedRoots, scannedAt: new Date().toISOString(), projects, errors };
}

/** Read-only analysis of a single project directory. */
export function analyzeProject(dir: string, cfg: OrchestratorConfig): ProjectInfo {
  const ignores = effectiveIgnores(cfg);
  const pkg = readPackageJson(dir);
  const { types, primaryType, markers } = detectTypes(dir, pkg);

  let fileCount = 0;
  let totalBytes = 0;
  let newest = 0;
  let hasTests = false;
  const secretHits: string[] = [];

  const walk = (d: string, depth: number) => {
    if (depth > 8 || fileCount >= cfg.maxFilesPerProject) return;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(d, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      if (fileCount >= cfg.maxFilesPerProject) return;
      const full = path.join(d, e.name);
      if (e.isDirectory()) {
        if (e.isSymbolicLink() || e.name.startsWith('.') || ignores.has(e.name)) continue;
        if (TEST_DIR_NAMES.has(e.name.toLowerCase())) hasTests = true;
        walk(full, depth + 1);
      } else if (e.isFile()) {
        fileCount++;
        try {
          const st = fs.statSync(full);
          totalBytes += st.size;
          if (st.mtimeMs > newest) newest = st.mtimeMs;
        } catch {
          // unreadable file — count it and move on
        }
        if (TEST_FILE_RE.test(e.name)) hasTests = true;
        if (looksLikeSecretFile(e.name) && secretHits.length < 20) {
          secretHits.push(path.relative(dir, full));
        }
      }
    }
  };
  walk(dir, 0);

  const topLevel = safeReaddir(dir);
  const hasReadme = topLevel.some((n) => n.toLowerCase() === 'readme.md');
  const hasLockfile = LOCKFILES.some((n) => topLevel.includes(n));
  const hasGit = fs.existsSync(path.join(dir, '.git'));
  const hasCI =
    fs.existsSync(path.join(dir, '.github', 'workflows')) ||
    topLevel.includes('.gitlab-ci.yml') ||
    topLevel.includes('.circleci');

  const base: Omit<ProjectInfo, 'scores'> = {
    name: path.basename(dir),
    path: dir,
    slug: slugify(path.basename(dir)),
    types,
    primaryType,
    markers,
    aiTools: detectAiTools(dir),
    fileCount,
    totalBytes,
    newestMtime: newest > 0 ? new Date(newest).toISOString() : null,
    daysSinceModified: newest > 0 ? Math.floor((Date.now() - newest) / 86_400_000) : null,
    hasGit,
    hasReadme,
    hasTests,
    hasLockfile,
    hasCI,
    envFiles: detectEnvFiles(dir),
    secretHits,
    gitignoreCoversEnv: gitignoreCoversEnv(dir),
    scripts: pkg?.scripts ?? [],
    dependencies: pkg?.dependencies ?? [],
    human: null,
  };

  return { ...base, scores: scoreProject(base, null) };
}

function safeReaddir(dir: string): string[] {
  try {
    return fs.readdirSync(dir);
  } catch {
    return [];
  }
}

export function slugify(name: string): string {
  const s = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return s || 'project';
}

/** Two projects named "api" in different folders must not share an output dir. */
function dedupeSlugs(projects: ProjectInfo[]): void {
  const seen = new Map<string, number>();
  for (const p of projects) {
    const count = seen.get(p.slug) ?? 0;
    seen.set(p.slug, count + 1);
    if (count > 0) {
      const hash = crypto.createHash('sha1').update(p.path).digest('hex').slice(0, 6);
      p.slug = `${p.slug}-${hash}`;
    }
  }
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(1)} MB`;
  return `${(n / 1024 ** 3).toFixed(2)} GB`;
}
