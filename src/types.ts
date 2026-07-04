/** Shared types for the orchestrator. */

export type ProjectType =
  | 'nextjs'
  | 'laravel'
  | 'react'
  | 'typescript'
  | 'node'
  | 'python'
  | 'php'
  | 'ruby'
  | 'go'
  | 'rust'
  | 'docker'
  | 'html'
  | 'unknown';

/** Display order also acts as detection precedence for the "primary" type. */
export const PROJECT_TYPE_PRECEDENCE: ProjectType[] = [
  'nextjs',
  'laravel',
  'react',
  'typescript',
  'node',
  'python',
  'php',
  'ruby',
  'go',
  'rust',
  'docker',
  'html',
  'unknown',
];

export interface OrchestratorConfig {
  /** Directories to scan for projects. */
  roots: string[];
  /** Where audit packets and reports are written. */
  out: string;
  /** How deep to descend looking for project roots. */
  maxDepth: number;
  /** Directory names to skip entirely (merged with built-in defaults). */
  ignore: string[];
  /** How many top projects get full audit packets in `workspace` mode. */
  topN: number;
  /** Hard cap on files counted per project (keeps scans fast). */
  maxFilesPerProject: number;
}

/**
 * The eight scoring dimensions, each 0–5.
 * businessImportance and revenuePotential cannot be inferred from disk;
 * they stay null until the user fills in HUMAN_CONTEXT.md.
 */
export interface ScoreCard {
  businessImportance: number | null;
  implementationMaturity: number;
  technicalDebtRisk: number;
  securitySecretsRisk: number;
  automationOpportunity: number;
  revenuePotential: number | null;
  easeOfImprovement: number;
  aiExecutionReadiness: number;
  /** Weighted composite, 0–100. Null human scores are treated as neutral 2.5. */
  priority: number;
  /** True when businessImportance/revenuePotential came from HUMAN_CONTEXT.md. */
  humanInputApplied: boolean;
}

/** Values parsed from a HUMAN_CONTEXT.md machine-readable block. */
export interface HumanContext {
  businessImportance: number | null;
  revenuePotential: number | null;
  active: 'active' | 'inactive' | 'unknown';
  preferredModel: string | null;
  notes: string | null;
}

export interface ProjectInfo {
  name: string;
  /** Absolute path to the project root. */
  path: string;
  /** Filesystem-safe folder name used under the audits output directory. */
  slug: string;
  types: ProjectType[];
  primaryType: ProjectType;
  /** Marker files that identified this as a project (package.json, go.mod, ...). */
  markers: string[];
  /** AI coding tools detected (Claude Code, Cursor, Codex, Copilot). */
  aiTools: string[];
  fileCount: number;
  totalBytes: number;
  /** ISO timestamp of the newest file seen, or null if nothing was readable. */
  newestMtime: string | null;
  daysSinceModified: number | null;
  hasGit: boolean;
  hasReadme: boolean;
  hasTests: boolean;
  hasLockfile: boolean;
  hasCI: boolean;
  /** .env-style files found at the project root. */
  envFiles: string[];
  /** Names of files that look like keys/credentials (never their contents). */
  secretHits: string[];
  /** null = no .gitignore to check. */
  gitignoreCoversEnv: boolean | null;
  /** npm scripts, if package.json exists. */
  scripts: string[];
  dependencies: string[];
  scores: ScoreCard;
  human: HumanContext | null;
}

export interface ScanResult {
  scannedRoots: string[];
  scannedAt: string;
  projects: ProjectInfo[];
  /** Directories that could not be read (permissions, etc.). */
  errors: string[];
}
