# Safety & Privacy

## What this tool does and does not do

**Does:**

- Read directory listings, file names, file sizes, and modification times
  under the roots you specify.
- Parse a handful of manifest files (`package.json`, `composer.json`,
  `.gitignore`) to detect project types and env hygiene.
- Write markdown reports and prompts into the output directory you choose
  (default `./audits` inside this repo).

**Does not:**

- Modify, move, or delete anything inside a scanned project. The scan path
  is read-only by design; there is no flag that changes this.
- Make network calls. There is no telemetry, no update check, no API client.
  You can verify: the source imports only `node:fs`, `node:path`, `node:os`,
  `node:util`, and `node:crypto` (for slug hashing).
- Read the contents of `.env` files, keys, or credentials. Secrets detection
  is filename-pattern-only, and the reports repeat file *names* only.
- Require or accept API keys.

## Where "execution" actually happens

The 80% execution phase runs in whatever tool you paste the prompt into —
Claude Code, Codex, Cursor, a chat window. That tool's own permission model
applies. This repo's contribution to safety at that stage is prompt design:

- Execution prompts scope the model to the approved plan and the project
  directory.
- Destructive or sensitive items must sit behind a "REQUIRES HUMAN
  CONFIRMATION" fence with a written `APPROVED:` line from you.
- Executors are instructed to never open, print, move, or commit secrets.
- Reviewer prompts treat the execution log as a claim to verify, not a fact.

Prompts are instructions, not enforcement. The enforcement layer is **you**:
run executors on a branch, review diffs before merging, and use your AI
tool's permission prompts rather than auto-approving everything.

## Handling of the generated reports

The audit packets summarize your private projects (paths, dependency names,
risk flags). Treat them accordingly:

- `audits/` is gitignored by default. Keep it that way in public forks.
- Pasting a packet into an AI model shares that summary with the model's
  provider under their data policy. The packets deliberately contain no file
  contents and no secret values, but the *existence* of paths and project
  names is data too. If a project is truly sensitive, don't paste its packet.
- Never paste actual `.env` contents, keys, or customer data into any model.
  If Fable's audit needs to know "is there a hardcoded secret in config.js",
  run that check locally (e.g. `git log --all -- .env`, `gitleaks`) and paste
  the *conclusion*.

## Recommended baseline before any execution loop

1. Project is a git repo with a clean baseline commit.
2. Executor works on a branch, never on main.
3. `.env` is gitignored and, if it was ever committed, keys are rotated.
4. You read the plan's REQUIRES HUMAN CONFIRMATION section yourself.

## Reporting security issues

If you find a way this tool writes outside its output directory, reads secret
contents, or touches the network — that's a bug of the highest severity.
Please open a GitHub issue (or contact the maintainer privately if you
believe it's exploitable).
