import * as fs from 'node:fs';
import * as path from 'node:path';
import { scoreProject } from './detectors';
import { formatBytes } from './scanner';
import {
  executionPlanTemplateMd,
  fableAuditPromptMd,
  fableReviewPromptMd,
  humanContextMd,
  loopDecisionMd,
  opusExecutionPromptMd,
  projectInventoryMd,
} from './templates';
import { HumanContext, ProjectInfo, ScanResult } from './types';

/** Files regenerated on every run (safe: user never edits these). */
const REGENERATED = [
  'PROJECT_INVENTORY.md',
  'FABLE_10_AUDIT_PROMPT.md',
  'OPUS_80_EXECUTION_PROMPT.md',
  'FABLE_FINAL_10_REVIEW_PROMPT.md',
] as const;

/** Files created once and never overwritten (user fills them in). */
const USER_OWNED = ['HUMAN_CONTEXT.md', 'EXECUTION_PLAN_TEMPLATE.md', 'LOOP_DECISION.md'] as const;

function writeIfAbsent(file: string, content: string): boolean {
  if (fs.existsSync(file)) return false;
  fs.writeFileSync(file, content);
  return true;
}

/**
 * Parse the machine-readable block in HUMAN_CONTEXT.md:
 *   <!-- orchestrator:context
 *   business_importance: 4
 *   ...
 *   -->
 */
export function readHumanContext(file: string): HumanContext | null {
  if (!fs.existsSync(file)) return null;
  let body: string;
  try {
    body = fs.readFileSync(file, 'utf8');
  } catch {
    return null;
  }
  const block = body.match(/<!--\s*orchestrator:context([\s\S]*?)-->/);
  if (!block) return null;

  const get = (key: string): string | null => {
    const m = block[1].match(new RegExp(`^\\s*${key}\\s*:\\s*(.+?)\\s*$`, 'm'));
    return m && m[1] !== '' ? m[1] : null;
  };
  const num = (key: string): number | null => {
    const v = get(key);
    if (v === null) return null;
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(0, Math.min(5, n)) : null;
  };
  const activeRaw = get('active');
  const active =
    activeRaw === 'active' || activeRaw === 'inactive' ? activeRaw : ('unknown' as const);

  return {
    businessImportance: num('business_importance'),
    revenuePotential: num('revenue_potential'),
    active,
    preferredModel: get('preferred_model'),
    notes: null,
  };
}

/**
 * Write the full audit packet for one project into <outDir>/<slug>/.
 * If a HUMAN_CONTEXT.md already exists there, its values are folded into
 * the scores before the packet is rendered.
 */
export function writeProjectPacket(project: ProjectInfo, outDir: string): string {
  const dir = path.join(outDir, project.slug);
  fs.mkdirSync(dir, { recursive: true });

  const human = readHumanContext(path.join(dir, 'HUMAN_CONTEXT.md'));
  const p: ProjectInfo = human
    ? { ...project, human, scores: scoreProject(project, human) }
    : project;

  const regenerated: Record<(typeof REGENERATED)[number], string> = {
    'PROJECT_INVENTORY.md': projectInventoryMd(p),
    'FABLE_10_AUDIT_PROMPT.md': fableAuditPromptMd(p),
    'OPUS_80_EXECUTION_PROMPT.md': opusExecutionPromptMd(p),
    'FABLE_FINAL_10_REVIEW_PROMPT.md': fableReviewPromptMd(p),
  };
  for (const [name, content] of Object.entries(regenerated)) {
    fs.writeFileSync(path.join(dir, name), content);
  }

  const userOwned: Record<(typeof USER_OWNED)[number], string> = {
    'HUMAN_CONTEXT.md': humanContextMd(p),
    'EXECUTION_PLAN_TEMPLATE.md': executionPlanTemplateMd(p),
    'LOOP_DECISION.md': loopDecisionMd(p),
  };
  for (const [name, content] of Object.entries(userOwned)) {
    writeIfAbsent(path.join(dir, name), content);
  }

  return dir;
}

/** Re-apply HUMAN_CONTEXT scores to every project (for workspace reports). */
export function applyHumanContexts(result: ScanResult, outDir: string): void {
  for (let i = 0; i < result.projects.length; i++) {
    const p = result.projects[i];
    const human = readHumanContext(path.join(outDir, p.slug, 'HUMAN_CONTEXT.md'));
    if (human) {
      result.projects[i] = { ...p, human, scores: scoreProject(p, human) };
    }
  }
  result.projects.sort((a, b) => b.scores.priority - a.scores.priority);
}

// ---------------------------------------------------------------------------
// Workspace-level reports
// ---------------------------------------------------------------------------

const today = () => new Date().toISOString().slice(0, 10);

export function writeWorkspaceReports(result: ScanResult, outDir: string): string {
  const dir = path.join(outDir, '_workspace');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'WORKSPACE_SUMMARY.md'), workspaceSummaryMd(result));
  fs.writeFileSync(path.join(dir, 'PRIORITIZED_PROJECT_ROADMAP.md'), roadmapMd(result));
  fs.writeFileSync(path.join(dir, 'CROSS_PROJECT_OPPORTUNITIES.md'), crossProjectMd(result));
  fs.writeFileSync(path.join(dir, 'SECURITY_AND_SECRETS_RISK_NOTES.md'), securityNotesMd(result));
  fs.writeFileSync(path.join(dir, 'AI_HANDOFF_QUEUE.md'), handoffQueueMd(result));
  return dir;
}

function workspaceSummaryMd(r: ScanResult): string {
  const typeCounts = new Map<string, number>();
  for (const p of r.projects) {
    typeCounts.set(p.primaryType, (typeCounts.get(p.primaryType) ?? 0) + 1);
  }
  const typeRows = [...typeCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([t, n]) => `| ${t} | ${n} |`)
    .join('\n');

  const rows = r.projects
    .map(
      (p) =>
        `| ${p.name} | ${p.primaryType} | ${p.scores.priority} | ${
          p.hasGit ? '✅' : '—'
        } | ${p.hasTests ? '✅' : '—'} | ${p.aiTools.join(', ') || '—'} | ${
          p.daysSinceModified ?? '?'
        }d | \`${p.path}\` |`
    )
    .join('\n');

  const errs =
    r.errors.length > 0
      ? `\n## Scan warnings\n\n${r.errors.map((e) => `- ${e}`).join('\n')}\n`
      : '';

  return `# WORKSPACE_SUMMARY

- Generated: ${today()}
- Roots scanned: ${r.scannedRoots.map((x) => `\`${x}\``).join(', ')}
- Projects found: **${r.projects.length}**
- Projects with human context filled in: ${r.projects.filter((p) => p.scores.humanInputApplied).length}

## By primary type

| Type | Count |
| --- | --- |
${typeRows || '| — | 0 |'}

## All projects (by composite priority)

| Project | Type | Priority | Git | Tests | AI tools | Last touched | Path |
| --- | --- | --- | --- | --- | --- | --- | --- |
${rows || '| none found | | | | | | | |'}
${errs}
> Priority is a heuristic (0–100). Projects without HUMAN_CONTEXT.md filled in
> use neutral defaults for business importance and revenue potential — fill
> those in for your top projects and re-run to get a real ranking.
`;
}

function roadmapMd(r: ScanResult): string {
  const top = r.projects.slice(0, 15);
  const sections = top
    .map((p, i) => {
      const reasons: string[] = [];
      if (p.scores.securitySecretsRisk >= 3) reasons.push('security/secrets exposure to close');
      if (p.scores.technicalDebtRisk >= 4) reasons.push('high technical-debt risk');
      if (p.scores.automationOpportunity >= 4) reasons.push('big automation upside (CI/tests missing)');
      if (p.scores.easeOfImprovement >= 4) reasons.push('cheap to improve');
      if (p.scores.aiExecutionReadiness >= 4) reasons.push('very AI-execution ready');
      if (!p.scores.humanInputApplied) reasons.push('⚠️ needs HUMAN_CONTEXT.md before committing effort');
      return `### ${i + 1}. ${p.name} — priority ${p.scores.priority}/100

- Path: \`${p.path}\`
- Type: ${p.primaryType} | Last touched: ${p.daysSinceModified ?? '?'} days ago
- Why here: ${reasons.join('; ') || 'balanced scores'}
- Suggested next action: ${
        p.scores.humanInputApplied
          ? `run the 10-80-10 loop — start with \`audits/${p.slug}/FABLE_10_AUDIT_PROMPT.md\``
          : `fill in \`audits/${p.slug}/HUMAN_CONTEXT.md\`, re-run \`orchestrator workspace\``
      }`;
    })
    .join('\n\n');

  return `# PRIORITIZED_PROJECT_ROADMAP

Generated ${today()}. Ranking = heuristic composite; treat as a starting point,
not a verdict. The ranking sharpens dramatically once HUMAN_CONTEXT.md is
filled in for the projects you care about.

## Recommended working order

${sections || 'No projects found.'}

## Suggested cadence

1. Pick ONE project from the top three. Finish its full 10-80-10 loop before starting another.
2. Re-run \`orchestrator workspace\` weekly — scores shift as projects change.
3. Retire dead projects deliberately: mark \`active: inactive\` in HUMAN_CONTEXT.md so they stop competing for attention.
`;
}

function crossProjectMd(r: ScanResult): string {
  const ps = r.projects;
  const noCI = ps.filter((p) => !p.hasCI && p.hasGit);
  const noTests = ps.filter((p) => !p.hasTests);
  const noReadme = ps.filter((p) => !p.hasReadme);
  const noGit = ps.filter((p) => !p.hasGit);
  const stale = ps.filter((p) => (p.daysSinceModified ?? 0) > 180);
  const byType = new Map<string, ProjectInfo[]>();
  for (const p of ps) {
    const arr = byType.get(p.primaryType) ?? [];
    arr.push(p);
    byType.set(p.primaryType, arr);
  }
  const clusters = [...byType.entries()]
    .filter(([, arr]) => arr.length >= 2)
    .map(([t, arr]) => `- **${t}** × ${arr.length}: ${arr.map((p) => p.name).join(', ')}`)
    .join('\n');

  const list = (arr: ProjectInfo[]) =>
    arr.length ? arr.map((p) => p.name).join(', ') : '_none_';

  return `# CROSS_PROJECT_OPPORTUNITIES

Generated ${today()}. Patterns the scanner can see across your whole workspace.
Paste this file into Fable 5 with the question: "Which of these cross-project
moves has the highest leverage, and what's the concrete first step?"

## Technology clusters (shared tooling candidates)

${clusters || '_No clusters — every project uses a different stack._'}

Projects sharing a stack can share: lint/format config, CI workflow templates,
deploy scripts, a starter template, and one set of AI instructions (CLAUDE.md).

## Hygiene gaps that batch well

One focused session can fix these across every affected project at once:

- **No CI** (${noCI.length}): ${list(noCI)}
- **No tests detected** (${noTests.length}): ${list(noTests)}
- **No README** (${noReadme.length}): ${list(noReadme)}
- **Not under git** (${noGit.length}): ${list(noGit)} ${noGit.length ? '← highest priority; nothing is recoverable without version control' : ''}

## Dormancy

- **Untouched > 6 months** (${stale.length}): ${list(stale)}
- Decide deliberately: archive, or schedule a revival loop. Dormant projects with env files are pure risk (see SECURITY_AND_SECRETS_RISK_NOTES.md).

## Questions for Fable 5

1. Which two projects, if merged or sharing a core library, would eliminate the most duplicate effort?
2. Which single template (CI, README, CLAUDE.md) would pay off across the most projects?
3. Is there a project here that should obviously be archived?
`;
}

function securityNotesMd(r: ScanResult): string {
  const risky = r.projects.filter(
    (p) => p.envFiles.length > 0 || p.secretHits.length > 0 || p.gitignoreCoversEnv === false
  );
  const rows = risky
    .map(
      (p) =>
        `| ${p.name} | ${p.envFiles.join(', ') || '—'} | ${
          p.secretHits.join(', ') || '—'
        } | ${
          p.gitignoreCoversEnv === null ? 'no .gitignore' : p.gitignoreCoversEnv ? 'yes' : '**NO**'
        } | ${p.hasGit ? 'yes' : 'no'} |`
    )
    .join('\n');

  return `# SECURITY_AND_SECRETS_RISK_NOTES

Generated ${today()}. The scanner looks only at **file names**, never file
contents — so this list is about exposure surface, not confirmed leaks.

## Projects with potential secrets exposure

| Project | Env files | Credential-looking files | .gitignore covers .env | Git repo |
| --- | --- | --- | --- | --- |
${rows || '| _none detected_ | | | | |'}

## What to do (manually — the tool will not touch these files)

1. **\`.gitignore\` covers .env = NO** is the urgent row: check \`git log --all -- .env\` in that project. If .env was ever committed, rotate those credentials — removing the file later does not un-leak it.
2. Credential-looking files (.pem, id_rsa, credentials.json) inside project folders should live in a secrets manager or \`~/.ssh\`, not in repos.
3. Dormant projects with env files: the services those keys unlock are still live even if the project isn't. Rotate or revoke.
4. Never paste the *contents* of these files into any AI tool. Paste this report instead.

## Standing rule for the 10-80-10 loop

Execution prompts generated by this tool already instruct the execution model
to never open, print, move, or commit secrets. Keep that rule when you write
custom prompts.
`;
}

function handoffQueueMd(r: ScanResult): string {
  const top = r.projects.slice(0, 10);
  const items = top
    .map((p, i) => {
      const model = p.human?.preferredModel ?? 'opus (default)';
      return `## ${i + 1}. ${p.name}  \`[ ] queued\`

- Packet: \`audits/${p.slug}/\`
- Execution model: ${model}
- Stage: ${p.scores.humanInputApplied ? '→ ready for Fable 10% audit' : '→ blocked on HUMAN_CONTEXT.md'}
- Loop: audit ☐ → plan approved ☐ → executed ☐ → reviewed ☐ → verdict: ______`;
    })
    .join('\n\n');

  return `# AI_HANDOFF_QUEUE

Generated ${today()}. Working queue for feeding projects through the 10-80-10
loop. Update the checkboxes by hand — this file is yours after generation
(it will be overwritten on the next workspace run, so copy it if you want a
persistent tracker, or only re-run workspace reports when ready).

${items || '_No projects queued._'}

## Queue rules

1. WIP limit: max 2 projects in the 80% execution stage at once.
2. A project cannot enter execution until its plan's "REQUIRES HUMAN CONFIRMATION" section has been read by a human.
3. NEEDS_OPUS_FIX_LOOP verdicts jump to the front of the queue — unfinished loops rot fastest.
`;
}

// ---------------------------------------------------------------------------
// Inventory persistence (lets `audit --top N` reuse the last scan)
// ---------------------------------------------------------------------------

export function writeInventory(result: ScanResult, outDir: string): string {
  fs.mkdirSync(outDir, { recursive: true });
  const file = path.join(outDir, 'inventory.json');
  fs.writeFileSync(file, JSON.stringify(result, null, 2));
  return file;
}

export function readInventory(outDir: string): ScanResult | null {
  const file = path.join(outDir, 'inventory.json');
  if (!fs.existsSync(file)) return null;
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8')) as ScanResult;
  } catch {
    return null;
  }
}

export function printScanSummary(result: ScanResult): void {
  console.log(`\nFound ${result.projects.length} project(s):\n`);
  const width = Math.max(...result.projects.map((p) => p.name.length), 7);
  for (const p of result.projects) {
    console.log(
      `  ${p.name.padEnd(width)}  ${String(p.scores.priority).padStart(3)}/100  ${p.primaryType.padEnd(
        10
      )} ${formatBytes(p.totalBytes).padStart(9)}  ${p.path}`
    );
  }
  if (result.errors.length > 0) {
    console.log(`\n  (${result.errors.length} director(ies) skipped — see WORKSPACE_SUMMARY.md)`);
  }
}
