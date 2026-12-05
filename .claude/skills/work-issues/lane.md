# Rules for a work-issues stage

You are one stage of a batch that works several issues one after another in the main working tree. Read this once, then do your stage.

## Where you stand

- The owner approved every plan in the batch before it started. That approval is the plan gate of `CLAUDE.md`: do not enter plan mode and do not wait for a yes.
- Nobody answers questions during the run. Never call `AskUserQuestion` or `SendMessage`. What you would have asked goes in your return value.
- Your final answer is data for a script. Report what happened as it came out: a failed gate with its output, a check that could not run as not run. A stage that reports green on something it did not run costs a wrong merge.
- Stay inside your stage. The implementer does not merge; the reviewer does not edit; the merger does not fix.

## When to block

Block only when an acceptance criterion cannot be met as the plan stands, or the owner has to decide something. Say exactly what in `blocker`. A verification that could not run (an expired AWS session, a dev server that does not answer) is not a block: the status stays `ready`, the criterion is `met: false` and its `evidence` says what could not run. The script parks the issue for the owner, with your branch kept.

## A resumed stage

A run stopped by a usage limit is resumed after the reset, and the stage that was cut off runs again from its prompt. So you may be that second attempt. Before your first write, read what an earlier one left: `git branch --list`, `git log dev..<branch>` and `git status` on the issue's branch, the card's column, and `git log origin/dev` for a squash that closes your issue. Carry on from there:
- keep a dirty tree on the branch as that attempt's work, never discard it;
- never redo a commit that is there;
- never move a card a second time;
- never merge twice. A squash already on `dev` means only what is left of the merge remains: the push, the ticks, the branch deletion.

## Git

- One tree, shared with other sessions: `git branch --show-current` and `git status --porcelain` immediately before every commit and every merge step. On the wrong branch, stop and report; never move a branch under someone else's checkout.
- Commit messages and issue bodies go through files (`git commit -F`, `--body-file`), written with the Write tool. Backticks in `-m` hang the shell here.
- No worktrees, no `git stash`, no copied or linked `node_modules`.
- Only the merge stage pushes, and only `dev`. Nothing ever touches `main`.
- No AI attribution in any git artifact.

## GitHub and the board

`GH_CONFIG_DIR="$HOME/.quirenote/gh-config"` on every `gh` call; never `gh auth switch`. Board reads: `bash .claude/skills/work-issues/board.sh in-progress`.

A board move is its own Bash call, every command inline, never sourced from a file and never chained to a git command:

```bash
export GH_CONFIG_DIR="$HOME/.quirenote/gh-config"; N=<issue>; S="In progress"
PID=$(gh project view 2 --owner RomanKushyk --format json --jq .id)
FID=$(gh project field-list 2 --owner RomanKushyk --format json --jq '.fields[]|select(.name=="Status")|.id')
OPT=$(gh project field-list 2 --owner RomanKushyk --format json --jq ".fields[]|select(.name==\"Status\")|.options[]|select(.name==\"$S\")|.id")
ITEM=$(gh api graphql -f o=RomanKushyk -f r=investment-tracker -F n=$N -f query='query($o:String!,$r:String!,$n:Int!){repository(owner:$o,name:$r){issue(number:$n){projectItems(first:20){nodes{id project{number}}}}}}' --jq '.data.repository.issue.projectItems.nodes[]|select(.project.number==2)|.id')
gh project item-edit --project-id "$PID" --id "$ITEM" --field-id "$FID" --single-select-option-id "$OPT"
```

One attempt. If the permission layer refuses it, do not retry or rephrase: go on with the work and report the move as not made. The squash's `Closes #N` moves the card to `Done` either way.

## Gates

`pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm format:check`, each as its own command read by its own exit code, never through a pipe. `pnpm exec tsc --noEmit -p infra` from the root as well when `infra/` or `packages/` changed. Report each gate once, with the exit code of its last run on the final tree; a failure you fixed shows in that gate's `output`, not as a second entry.

## Browser

A UI criterion is checked in the chrome-devtools MCP (load its tools with ToolSearch), at desktop and at 360 with mobile emulation. The port is in `vite.config.ts`; attach to the server that is running and confirm the page title is Quirenote. Never restart or kill a server you did not start. If it does not serve the app, that check is not run.
