---
name: work-issues
description: 'Work a batch of up to five unblocked Ready issues unattended, through a dynamic workflow that takes them one after another: plans for all, one approval round, then implement, review, fix and squash-merge each into dev. Use when the owner asks for several issues at once: "work the next five", "take the next 3 issues", "run a batch", "work #12 #15 #20", "clear the Ready column". Not for a single issue (work-issue), triage (triage-issue) or a multi-part ask (plan-epic).'
argument-hint: '[count 1-5 | #N #M ...]'
disable-model-invocation: true
---

# Work a batch of issues

`work-issue`, run over up to five picks by two workflows with the owner's approval between them. Progress, copied and ticked as you go:

```
- [ ] 1 Preflight green, the batch picked
- [ ] 2 Plan workflow returned, plans read
- [ ] 3 One approval round: which issues run, every open question answered
- [ ] 4 Run workflow returned
- [ ] 5 Results checked against the repo and the board, reported
```

## Why it has this shape

**Lanes run in order, not side by side.** Each issue is claimed, merged and pushed before the next is claimed, in the main tree. That keeps "one issue at a time" and an empty `In progress` true at every moment, starts every branch from a `dev` that already holds the batch's earlier merges, and spends tokens at the pace of one working agent. Coding lanes are coupled work: the review, the fixes and the merge do not overlap, so side-by-side lanes buy little wall-clock and add worktrees, conflicts and a token burst.

**Planning is the only overlap**, two at a time, because it is read-only.

**Approval sits between two workflows**, because a workflow cannot stop to ask. Nothing of an issue's is written before its plan is approved, as in `work-issue`; the batch asks once for all of them.

**Each stage is a fresh agent on the cheapest model that fits**: Opus plans and reviews, Sonnet implements, fixes and merges. The reviewer never saw the implementer's reasoning. The script, not an agent, decides whether a review round repeats, whether an issue merges and when the batch stops.

**An issue that cannot merge is parked, not forced**: branch kept, card back to `Ready`, a comment with the reason. The batch goes on, and stops after two in a row.

**A usage limit pauses the batch, never parks it**, because a limit says nothing about the issue. Claude Code pauses a workflow at a limit and goes on after the reset by itself. Where it cannot, the stage that died stops the batch where it stands, and the session resumes the run after the reset (*A usage limit*).

`$SKILL` is this skill's directory, `$SCRATCH` the session scratchpad; both go into the workflows as absolute paths with forward slashes.

## Inputs

- A count, 1 to 5; none given means 5. Or issue numbers, at most five: more is refused, not trimmed.
- Anything else in the request is a constraint that goes into the approval round and, once approved, into the plans.

## Step 1: Preflight, pick

Each is a stop, reported with what was found, before any workflow starts:

```bash
git status --porcelain                  # must print nothing: the lanes check branches out in this tree
git fetch origin --prune && git status -sb   # on dev, level with origin/dev
bash "$SKILL/board.sh" in-progress      # must print nothing
bash "$SKILL/board.sh" ready            # the candidates, in board order
```

The pick, from the `ready` lines, top down until the count is reached:

- a due `observation` first — the date in its title has come — lowest number first; one whose date is still ahead is skipped;
- then the lines of the lowest open milestone, in the order printed;
- skipped, each named in the report with its reason: an `epic`, a `[BRIEF]` issue (its design session needs the owner), a `question`.

Named issues are checked against the same lines; one that is not there is dropped from the batch with the Status or blocker that keeps it out. Fewer candidates than asked is a smaller batch, never a relaxed rule.

## Step 2: Plan

```
Workflow({ scriptPath: "$SKILL/plan.js", args: { scratch: "$SCRATCH", issues: [{ n, title }, ...] } })
```

It returns `plans` (one per issue: `ready`, `summary`, `files`, `ui`, `needsAws`, `questions`, and the path of `plan-N.md`) and `overlaps`. If it also returns `stopped`, a planner died: see *A usage limit*. Read every plan file whole: these are what the owner approves and all an implementer gets. A plan that names intentions instead of files and checks is sent back by editing it here, not by hoping.

An issue that came back `ready: false` leaves the batch; its finding goes into the round as information, and its fix is `triage-issue`'s. One whose criteria need the owner during the work — a design session inside an issue no `[BRIEF]` title marks — comes back the same way, and is `work-issue`'s to run in a session.

## Step 3: One approval round

Show each plan in chat: the summary, the files, the plan file's full path. Then one `AskUserQuestion` round carrying:

- which of the planned issues run (multi-select);
- every planner question, with its researched options and their sources;
- each overlap: the later plan was written against code the earlier one will change, so the owner may drop it or let its implementer re-read;
- an environment gap: a plan with `needsAws` when `aws sts get-caller-identity` fails (the owner runs `! aws login`), a plan with `ui` when the port in `vite.config.ts` does not serve Quirenote.

Write the answers into each `plan-N.md` under `Answers:` and rewrite the items they change. No answer, no run: silence approves nothing.

## Step 4: Run

Step 1's three checks again, since time has passed. Then:

```
Workflow({ scriptPath: "$SKILL/run.js", args: { issues: [{ n, title, plan: "$SCRATCH/plan-N.md" }, ...] } })
```

Approved issues only, in pick order. It runs in the background, for an hour or more with five. While it runs:

- touch neither the tree nor the board, and start no other work in this checkout: the lanes own both;
- never `SendMessage` a workflow agent — it forks a second copy of it. A lane that needs news gets it from the next stage's prompt;
- if the run returns an issue as `stopped`, or the run dies, follow *A usage limit*.

## A usage limit

There are two layers, per `code.claude.com/docs/en/workflows.md` (*When a run hits your usage limit*) and `interactive-mode.md` (*Wait for a usage limit to reset*).

1. **The platform pauses the run.** Agents that hit the limit wait for the reset, no new agent starts, and the run goes on after the reset with nothing to do here. This session's own turn waits the same way. The pause needs all of these:
   - an interactive session on Claude Code 2.1.271 or later;
   - `autoContinueAtUsageLimit` on, which is the default (`/config`);
   - a reset within 24 hours;
   - at most two waits in the run.
2. **Past that, the script stops.** A third hit in one run, a weekly limit more than 24 hours out, or the setting off makes the agent fail and its `agent()` return null.
   - `run.js` returns that issue as `stopped`, with its `stage`, and the rest as `not started`.
   - `plan.js` returns `stopped: { lost, notStarted }`.
   - Nothing is parked. The card, the branch and the tree stay as the cut-off stage left them: they are where the resume starts, and `lane.md` tells a re-run stage how to pick them up.

On a stop:

1. **Find why.** The run's `journal.jsonl` has a `"type":"failed"` line with the stage's `agentId`. The end of `agent-<agentId>.jsonl` beside it holds the error. A usage limit reads `You've hit your … limit · resets <time>` (`errors.md`).
2. **A limit that resets within 24 hours.** Arm one `CronCreate` with `recurring: false`, a few minutes past the reset and off :00 and :30. Its prompt carries everything a resumed session needs: "Resume work-issues run `<runId>`: `Workflow({ scriptPath: "$SKILL/run.js", resumeFromRunId: "<runId>", args: <the args, verbatim> })`, then Step 5 of the work-issues skill." For a planning stop, use `plan.js` and go on from Step 2. Tell the owner the time. The job lives in this session only, so the session must stay open.
3. **At the resume, read, don't reset.** The cron's prompt runs only once this session is idle, so check the stop is still there: `git status -sb` and `board.sh in-progress`. Expected:
   - `In progress` holds the stopped issue;
   - the tree may be dirty on that issue's branch.

   Anything else means the owner has moved things: stop and report. Relaunch with the same script and args, unedited: an edited prompt misses the cache and runs merged stages again. Finished stages come back from cache, and the failed one runs again, because a failed agent is never cached.
4. **A weekly limit, or a reset more than 24 hours out.** Report the stop and the reset time; the owner resumes with the same call.
5. **Not a limit** (an agent the owner stopped, another API error). Report the stage and the error, and resume only on the owner's word. Otherwise the owner takes the issue to `work-issue` as a resume.
6. **A resumed run that stops again at the same stage** with no limit in its transcript: report it, and do not resume a third time.

## Step 5: Check and report

The workflow's return is a claim. Before reporting:

```bash
git status -sb && git log --oneline origin/dev -8      # on dev, clean, one squash per merged issue
bash "$SKILL/board.sh" in-progress                     # empty
GH_CONFIG_DIR="$HOME/.quirenote/gh-config" gh run list --branch dev --limit 5
```

and for each merged issue, `gh issue view N --json state,body`: closed, boxes ticked. Then one table: issue, outcome (merged with its sha and review rounds · parked with the reason and the branch · stopped at its stage, and when the resume is armed or why it is not · not started), and what is left for the owner — a board move the permission layer refused (`claimed: false`, `cardMoved: false`), a parked branch to resume with `work-issue`, a stop that waits on the owner, a red deploy. A parked issue whose reason is the review cap still owes its root-cause comment's substance: write it from the journal's findings.

## Tuning

The constants at the top of `run.js` and the `model` on each `agent()` call are the levers: the review cap, the two-failures stop, the token reserve under a `+500k`-style budget, the planners' pair size in `plan.js`. Rules every stage shares live in `lane.md`; a stage's own instructions are its prompt in the script.

## Not this skill

One issue, or a resume of a parked one: `work-issue`. Raw issues: `triage-issue`. A multi-part ask: `plan-epic`. Re-sorting the board: `order-milestone`.
