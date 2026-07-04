#!/usr/bin/env node
/**
 * fable-opus-10-80-10-orchestrator CLI.
 *
 * Read-only by default: scans configured directories, writes markdown audit
 * packets locally. Never modifies scanned projects, never calls the network.
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import { parseArgs } from 'node:util';
import { expandPath, loadConfig, writeStarterConfig, CONFIG_FILENAME } from './config';
import { analyzeProject, scanRoots } from './scanner';
import {
  applyHumanContexts,
  printScanSummary,
  readInventory,
  writeInventory,
  writeProjectPacket,
  writeWorkspaceReports,
} from './reporters';
import { OrchestratorConfig, ScanResult } from './types';

const HELP = `fable-opus-10-80-10-orchestrator — local 10-80-10 AI workflow tool

USAGE
  orchestrator <command> [options]

COMMANDS
  init                        Write a starter ${CONFIG_FILENAME} in the current directory
  scan                        Find projects under the configured/given roots,
                              write inventory + workspace reports
  audit                       Generate per-project audit packets
  workspace                   scan + audit packets for top projects, in one shot
  demo                        Run the full pipeline against examples/demo-project
  help                        Show this message

OPTIONS
  --root <dir>                Root directory to scan (repeatable). Default: config roots
  --roots <dir> [<dir>...]    Alias for multiple --root values (workspace command)
  --out <dir>                 Output directory (default: ./audits or config "out")
  --max-depth <n>             How deep to look for projects (default: 4)
  --project <dir>             Audit one specific project directory (repeatable)
  --top <n>                   With audit: generate packets for top N from last scan
  --json                      With scan: also print the inventory as JSON to stdout

EXAMPLES
  orchestrator init
  orchestrator scan --root ~/Projects --out ./audits
  orchestrator scan --root ~/Developer --max-depth 4
  orchestrator audit --project ~/Projects/my-app
  orchestrator audit --top 5
  orchestrator workspace --root ~/Projects --root ~/Developer --root ~/Documents/code

This tool is read-only toward your projects. It only writes inside the
output directory (and ${CONFIG_FILENAME} on init). It makes no network calls.
`;

interface CliOptions {
  roots: string[];
  out: string | undefined;
  maxDepth: number | undefined;
  projects: string[];
  top: number | undefined;
  json: boolean;
}

function parse(argv: string[]): { command: string; opts: CliOptions } {
  const command = argv[0] ?? 'help';
  const { values, positionals } = parseArgs({
    args: argv.slice(1),
    allowPositionals: true,
    options: {
      root: { type: 'string', multiple: true },
      roots: { type: 'string', multiple: true },
      out: { type: 'string' },
      'max-depth': { type: 'string' },
      project: { type: 'string', multiple: true },
      top: { type: 'string' },
      json: { type: 'boolean', default: false },
    },
  });

  const maxDepth = values['max-depth'] !== undefined ? Number(values['max-depth']) : undefined;
  if (maxDepth !== undefined && (!Number.isInteger(maxDepth) || maxDepth < 0)) {
    throw new Error(`--max-depth must be a non-negative integer, got "${values['max-depth']}"`);
  }
  const top = values.top !== undefined ? Number(values.top) : undefined;
  if (top !== undefined && (!Number.isInteger(top) || top < 1)) {
    throw new Error(`--top must be a positive integer, got "${values.top}"`);
  }

  return {
    command,
    opts: {
      // treat bare positionals after --roots style usage as roots too
      roots: [...(values.root ?? []), ...(values.roots ?? []), ...positionals],
      out: values.out,
      maxDepth,
      projects: values.project ?? [],
      top,
      json: values.json ?? false,
    },
  };
}

function resolveConfig(opts: CliOptions): { cfg: OrchestratorConfig; outDir: string } {
  const cfg = loadConfig();
  if (opts.maxDepth !== undefined) cfg.maxDepth = opts.maxDepth;
  const outDir = expandPath(opts.out ?? cfg.out);
  return { cfg, outDir };
}

function runScan(opts: CliOptions, quiet = false): ScanResult {
  const { cfg, outDir } = resolveConfig(opts);
  const roots = opts.roots.length > 0 ? opts.roots : cfg.roots;
  console.log(`Scanning ${roots.join(', ')} (max depth ${cfg.maxDepth})...`);
  const result = scanRoots(roots, cfg);
  applyHumanContexts(result, outDir);
  writeInventory(result, outDir);
  writeWorkspaceReports(result, outDir);
  if (!quiet) {
    printScanSummary(result);
    console.log(`\nInventory + workspace reports written to ${outDir}`);
    console.log(`Next: orchestrator audit --top ${Math.min(5, result.projects.length) || 1}`);
  }
  if (opts.json) console.log(JSON.stringify(result, null, 2));
  return result;
}

function runAudit(opts: CliOptions): void {
  const { cfg, outDir } = resolveConfig(opts);

  if (opts.projects.length > 0) {
    for (const raw of opts.projects) {
      const dir = expandPath(raw);
      if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) {
        console.error(`Skipping ${dir}: not a directory`);
        continue;
      }
      const project = analyzeProject(dir, cfg);
      const packetDir = writeProjectPacket(project, outDir);
      console.log(`Audit packet: ${packetDir}`);
    }
    console.log('\nNext: fill in HUMAN_CONTEXT.md, then paste FABLE_10_AUDIT_PROMPT.md into Fable 5.');
    return;
  }

  const inventory = readInventory(outDir);
  if (!inventory) {
    throw new Error(
      `No inventory found in ${outDir}. Run "orchestrator scan" first, or use --project <dir>.`
    );
  }
  applyHumanContexts(inventory, outDir);
  const n = opts.top ?? Math.min(cfg.topN, inventory.projects.length);
  const chosen = inventory.projects.slice(0, n);
  for (const p of chosen) {
    console.log(`Audit packet: ${writeProjectPacket(p, outDir)}`);
  }
  console.log(`\nGenerated ${chosen.length} packet(s) from the last scan (top by priority).`);
  console.log('Next: fill in HUMAN_CONTEXT.md for each, then start with FABLE_10_AUDIT_PROMPT.md.');
}

function runWorkspace(opts: CliOptions): void {
  const { cfg, outDir } = resolveConfig(opts);
  const result = runScan(opts, true);
  const n = opts.top ?? Math.min(cfg.topN, result.projects.length);
  for (const p of result.projects.slice(0, n)) {
    writeProjectPacket(p, outDir);
  }
  printScanSummary(result);
  console.log(`\nWorkspace reports: ${path.join(outDir, '_workspace')}`);
  console.log(`Audit packets for top ${n} project(s): ${outDir}/<project-slug>/`);
  console.log('\nSuggested flow:');
  console.log('  1. Read _workspace/PRIORITIZED_PROJECT_ROADMAP.md');
  console.log('  2. Fill in HUMAN_CONTEXT.md for the projects you care about');
  console.log('  3. Re-run this command — the ranking will sharpen');
  console.log('  4. Paste FABLE_10_AUDIT_PROMPT.md into Fable 5 and begin the loop');
}

function runDemo(): void {
  // dist/cli.js lives one level below the repo root
  const repoRoot = path.resolve(__dirname, '..');
  const demoProject = path.join(repoRoot, 'examples', 'demo-project');
  if (!fs.existsSync(demoProject)) {
    throw new Error(`Demo project not found at ${demoProject}`);
  }
  const outDir = path.join(repoRoot, 'audits', 'demo');
  console.log('Running demo against examples/demo-project (read-only)...\n');

  const cfg = loadConfig();
  const result = scanRoots([path.join(repoRoot, 'examples')], cfg);
  applyHumanContexts(result, outDir);
  writeInventory(result, outDir);
  writeWorkspaceReports(result, outDir);
  for (const p of result.projects) writeProjectPacket(p, outDir);

  printScanSummary(result);
  console.log(`\nDemo output written to ${outDir}`);
  console.log('Look at:');
  console.log('  audits/demo/_workspace/WORKSPACE_SUMMARY.md');
  console.log('  audits/demo/demo-project/FABLE_10_AUDIT_PROMPT.md');
  console.log('  audits/demo/demo-project/HUMAN_CONTEXT.md');
}

function main(): void {
  const argv = process.argv.slice(2);
  let parsed: { command: string; opts: CliOptions };
  try {
    parsed = parse(argv);
  } catch (err) {
    console.error(`Error: ${(err as Error).message}\n`);
    console.error('Run "orchestrator help" for usage.');
    process.exit(1);
  }
  const { command, opts } = parsed;

  try {
    switch (command) {
      case 'init': {
        const file = writeStarterConfig();
        console.log(`Wrote ${file}`);
        console.log('Edit the "roots" array, then run: orchestrator scan');
        break;
      }
      case 'scan':
        runScan(opts);
        break;
      case 'audit':
        runAudit(opts);
        break;
      case 'workspace':
        runWorkspace(opts);
        break;
      case 'demo':
        runDemo();
        break;
      case 'help':
      case '--help':
      case '-h':
        console.log(HELP);
        break;
      default:
        console.error(`Unknown command: ${command}\n`);
        console.log(HELP);
        process.exit(1);
    }
  } catch (err) {
    console.error(`Error: ${(err as Error).message}`);
    process.exit(1);
  }
}

main();
