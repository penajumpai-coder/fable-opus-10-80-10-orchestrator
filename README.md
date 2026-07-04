# fable-opus-10-80-10-orchestrator

**Audit every coding project on your Mac, then run each one through a
10-80-10 AI workflow: Fable 5 plans, Opus/Codex executes, Fable 5 reviews.**

Local-first. Read-only by default. No API keys. No network calls. It scans
your directories, scores your projects, and generates markdown "audit packets"
you paste into the AI tool of your choice.

```
┌─────────────────────────────────────────────────────────────┐
│                      THE 10-80-10 LOOP                       │
│                                                              │
│   FABLE 5 (10%)          OPUS / CODEX (80%)     FABLE 5 (10%)│
│   ─────────────          ──────────────────     ─────────────│
│   deep audit        →    implements the    →    reviews the  │
│   strategy               approved plan,         diff & log,  │
│   prioritization         logs everything        verdict:     │
│   execution plan                                APPROVE or   │
│        ▲                                        loop again ──┼──┐
│        └────────────────────────────────────────────────────┼──┘
└─────────────────────────────────────────────────────────────┘
```

## Why 10-80-10?

Frontier "thinking" models are at their best doing strategy, prioritization,
and skeptical review — and they're expensive to run for hours of mechanical
implementation. Execution-oriented models and agent tools (Claude Opus, Codex,
Claude Code, Cursor) are great at grinding through a well-specified plan.

So split the work:

1. **First 10% — Fable 5.** Deep project discovery, audit, security review,
   prioritization, and a precise execution plan with success criteria.
2. **Middle 80% — Opus / Codex / Claude Code.** Implements *only* the approved
   plan, incrementally, with a written execution log.
3. **Final 10% — Fable 5.** Reviews the work against the plan, hunts for
   regressions and shortcuts, and issues a verdict: `APPROVE`,
   `APPROVE_WITH_NOTES`, `NEEDS_OPUS_FIX_LOOP` (with a new plan), or
   `NEEDS_HUMAN_DECISION`.

The tool is **model-agnostic**: the generated prompts name Fable and Opus
because that's the intended pairing, but they work with any capable
planner/executor combination. You are the transport layer — you paste prompts
and save outputs. Nothing is sent anywhere automatically.

## Privacy & safety model

- **Read-only toward your projects.** The scanner never writes inside a
  scanned project. All output goes to a separate audits directory.
- **No network calls, no API keys, no telemetry.** Ever.
- **File names only, never contents**, for secrets detection. `.env` and
  key-looking files are *flagged*, not read.
- **Execution is opt-in and out-of-band.** The "80%" happens in whatever AI
  tool you paste the prompt into — under that tool's own permission model,
  with you watching.

See [docs/SAFETY_AND_PRIVACY.md](docs/SAFETY_AND_PRIVACY.md) for details.

## Quick start (macOS)

Requires Node.js ≥ 18.11 (`brew install node` if needed).

```bash
git clone https://github.com/penajumpai-coder/fable-opus-10-80-10-orchestrator.git
cd fable-opus-10-80-10-orchestrator
npm install
npm run build

# See it work on the bundled fake project — writes to audits/demo/
npm run demo

# Now for real: point it at your own directories
node dist/cli.js scan --root ~/Projects --root ~/Developer

# Or install the `orchestrator` command globally
npm link
orchestrator workspace --root ~/Projects --root ~/Developer
```

More detail in [docs/MAC_SETUP.md](docs/MAC_SETUP.md).

## Commands

| Command | What it does |
| --- | --- |
| `orchestrator init` | Write a starter `orchestrator.config.json` |
| `orchestrator scan --root ~/Projects` | Find projects, write inventory + 5 workspace reports |
| `orchestrator audit --project ~/Projects/my-app` | Generate a full audit packet for one project |
| `orchestrator audit --top 5` | Packets for the top 5 projects from the last scan |
| `orchestrator workspace --root A --root B` | Scan + workspace reports + packets for top N, in one shot |
| `orchestrator demo` | Full pipeline against `examples/demo-project` |

npm script shortcuts: `npm run scan`, `npm run audit`, `npm run workspace`,
`npm run demo` (append CLI flags after `--`, e.g. `npm run scan -- --root ~/Developer`).

## What gets generated

**Per project** (`audits/<project>/`):

| File | Purpose |
| --- | --- |
| `PROJECT_INVENTORY.md` | Facts: type, size, git/tests/CI status, risk flags, scores |
| `HUMAN_CONTEXT.md` | **You fill this in** — purpose, value, constraints (never overwritten) |
| `FABLE_10_AUDIT_PROMPT.md` | Paste into Fable 5 → produces the execution plan |
| `EXECUTION_PLAN_TEMPLATE.md` | The structure Fable's plan must follow |
| `OPUS_80_EXECUTION_PROMPT.md` | Paste (with the plan) into Opus/Codex/Claude Code |
| `FABLE_FINAL_10_REVIEW_PROMPT.md` | Paste (with plan + log) into Fable 5 → verdict |
| `LOOP_DECISION.md` | Running history of verdicts per iteration (never overwritten) |

**Workspace-wide** (`audits/_workspace/`): `WORKSPACE_SUMMARY.md`,
`PRIORITIZED_PROJECT_ROADMAP.md`, `CROSS_PROJECT_OPPORTUNITIES.md`,
`SECURITY_AND_SECRETS_RISK_NOTES.md`, `AI_HANDOFF_QUEUE.md`.

## The workflow, end to end

```
A. orchestrator workspace --root ~/Projects        # scan everything
B. Fill in HUMAN_CONTEXT.md for your top projects   # 5 min each, huge payoff
C. Re-run workspace                                 # ranking sharpens
D. Paste FABLE_10_AUDIT_PROMPT.md into Fable 5
E. Save Fable's plan as EXECUTION_PLAN.md
F. Paste OPUS_80_EXECUTION_PROMPT.md + EXECUTION_PLAN.md into Opus/Codex/Claude Code
G. Executor writes EXECUTION_LOG.md as it works
H. Paste FABLE_FINAL_10_REVIEW_PROMPT.md + plan + log (+ diff) into Fable 5
I. Record the verdict in LOOP_DECISION.md; loop to F if NEEDS_OPUS_FIX_LOOP
```

Full walkthrough with worked examples: [docs/10-80-10-WORKFLOW.md](docs/10-80-10-WORKFLOW.md).

## What it detects

Node, TypeScript, Next.js, React, Python, PHP/Laravel, Ruby, Go, Rust,
Dockerized apps, plain HTML — plus traces of AI coding tools (Claude Code,
Cursor, Codex, Copilot, Aider, Windsurf). It skips `node_modules`, `.git`,
`dist`, `build`, `.next`, `vendor`, `__pycache__`, `.venv`, `target`,
`coverage`, and other generated/vendored/media directories.

Projects are scored 0–5 on eight dimensions — business importance,
implementation maturity, technical debt risk, security/secrets risk,
automation opportunity, revenue potential, ease of improvement, and
AI-execution readiness — rolled into a 0–100 priority. Two of those
dimensions (business importance, revenue) can't be inferred from disk, which
is exactly what `HUMAN_CONTEXT.md` is for.

## Limitations

- **Heuristics, not judgment.** Scores are starting points. A 90/100 dormant
  experiment can matter less than a 40/100 client project — that's why
  HUMAN_CONTEXT.md exists.
- **Monorepos count as one project.** Scanning stops at the first marker file.
  Point `--project` at a sub-package to audit it individually.
- **Secrets detection is name-based.** It flags `.env` and key-like filenames;
  it cannot find a hardcoded token inside `config.js`. Ask Fable to check for
  that during the 10% audit.
- **The tool doesn't run models.** It generates prompts and reports; quality
  of the audit depends on the model you paste them into.

## Contributing

PRs welcome. Ground rules:

- Keep the core dependency-free (Node built-ins only; TypeScript as a dev dep).
- The scan path must stay read-only and offline — no exceptions.
- New detectors need a fixture under `examples/` exercised by `npm run demo`.
- Keep prompts editable by humans: plain markdown, no templating DSLs.

Good first issues: more language detectors (Swift/Elixir/Kotlin), monorepo
sub-package awareness, a `--format json` reporter, smarter test detection.

## Disclaimer

This tool creates prompts and reports. It does **not** guarantee the
correctness, completeness, or security of any audit, plan, or AI-generated
change. Review AI output before running it, keep backups (use git!), and
never paste secrets into any model. You are the final 10% of the final 10%.

## License

[MIT](LICENSE)
