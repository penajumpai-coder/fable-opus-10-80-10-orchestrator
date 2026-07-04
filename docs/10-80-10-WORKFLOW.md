# The 10-80-10 Workflow, in Detail

The 10-80-10 split assigns each phase of a work loop to the kind of
intelligence that's best (and most economical) at it:

| Phase | Share | Actor | Job |
| --- | --- | --- | --- |
| Plan | 10% | Fable 5 (or your best reasoning model) | Audit, strategize, prioritize, write the execution plan |
| Execute | 80% | Opus / Codex / Claude Code / Cursor | Implement exactly the approved plan, log everything |
| Review | 10% | Fable 5 again | Verify against the plan, catch regressions, issue a verdict |

The human sits **between every phase**. You approve the plan before execution,
and you read the verdict before the next loop. That's the safety model: no
phase hands work to the next phase without passing through you.

## Phase 0 — Scan (the tool's job)

```bash
orchestrator workspace --root ~/Projects --root ~/Developer
```

This produces the workspace reports and, for the top projects, an audit
packet folder. Read `_workspace/PRIORITIZED_PROJECT_ROADMAP.md` and pick ONE
project. Resist starting three loops at once; unfinished loops rot.

## Phase 0.5 — Human context (your job, 5 minutes)

Open `audits/<project>/HUMAN_CONTEXT.md` and fill it in. This is the
highest-leverage five minutes in the whole workflow:

- The scanner can see that a project has no tests. It cannot see that the
  project bills real customers, or that you're afraid of its billing page.
- Constraints you write here become hard rules in every downstream prompt.
- The 0–5 numbers in the machine-readable block feed back into the priority
  ranking on the next scan.

See `examples/HUMAN_CONTEXT.example.md` for what "well filled-in" looks like.

## Phase 1 — The first 10% (Fable 5)

Open `FABLE_10_AUDIT_PROMPT.md`. Paste it into Fable 5 along with your
HUMAN_CONTEXT.md. Two ways to run it:

- **Chat (claude.ai):** paste the prompt + context; Fable audits from the
  packet's facts. Good for a strategic pass.
- **Claude Code with Fable selected, cwd = the project:** best option — Fable
  can actually read the code before planning. The prompt tells it to.

Fable produces an execution plan following `EXECUTION_PLAN_TEMPLATE.md`.
**Read it.** Especially the "REQUIRES HUMAN CONFIRMATION" section — approve
items by writing `APPROVED:` in front of them, or delete them. Save the
result as `EXECUTION_PLAN.md` in the audit folder.

## Phase 2 — The 80% (Opus / Codex / Claude Code)

Open your execution tool **in the project directory**. Paste
`OPUS_80_EXECUTION_PROMPT.md` followed by the approved `EXECUTION_PLAN.md`.

The prompt binds the executor to:

- the plan and nothing but the plan (objections go in the log, not the code),
- incremental commits, one per task,
- running the plan's verification commands after each task,
- never touching secrets,
- producing an honest `EXECUTION_LOG.md`.

Practical tips:

- Work on a branch: `git checkout -b ai/loop-1` before you start.
- If the project isn't a git repo, make it one first (`git init && git add -A
  && git commit -m "pre-AI baseline"`). A baseline commit is your rollback.
- Save the executor's `EXECUTION_LOG.md` into the audit folder.

## Phase 3 — The final 10% (Fable 5)

Paste `FABLE_FINAL_10_REVIEW_PROMPT.md` + `EXECUTION_PLAN.md` +
`EXECUTION_LOG.md` into Fable 5. If it's a git repo, include the diff:

```bash
git diff main...ai/loop-1 > loop1.diff        # attach or paste this too
```

Fable reviews skeptically (the log is a claim, not evidence) and returns one
verdict:

| Verdict | Your move |
| --- | --- |
| `APPROVE` | Merge the branch. Done. |
| `APPROVE_WITH_NOTES` | Merge; copy notes into HUMAN_CONTEXT.md → Known issues |
| `NEEDS_OPUS_FIX_LOOP` | Fable includes plan N+1 — save it as EXECUTION_PLAN.md, go to Phase 2 |
| `NEEDS_HUMAN_DECISION` | Fable states the exact question. Answer it, then re-plan |

Record each verdict in `LOOP_DECISION.md` — it becomes the project's audit
history over time.

## Loop hygiene

- **One plan iteration = one branch.** Never let loop 2 start on top of an
  unreviewed loop 1.
- **WIP limit of 2** projects in Phase 2 across your whole workspace.
- **Two consecutive `NEEDS_OPUS_FIX_LOOP` verdicts** on the same tasks means
  the plan is the problem, not the executor. Go back to Phase 1 with the two
  failed logs as extra context.
- Re-run `orchestrator workspace` weekly; completed loops change the scores.
