export const meta = {
  name: 'work-issues-run',
  description: 'Work the approved issues one after another in the main tree: implement, review, fix, merge into dev, then the next',
  phases: [
    { title: 'Implement', detail: 'claim, branch, failing test, change, gates, browser', model: 'sonnet' },
    { title: 'Review', detail: 'fresh context, read-only, findings with a failure scenario', model: 'opus' },
    { title: 'Fix', detail: 'each finding measured, then fixed or declined in writing', model: 'sonnet' },
    { title: 'Merge', detail: 'gates again, criteria ticked, squash into dev, push', model: 'sonnet' },
    { title: 'Park', detail: 'an issue that cannot merge: branch kept, card back to Ready, comment', model: 'sonnet' },
  ],
}

// args: { issues: [{ n, title, plan }] } — the approved ones, in pick order; plan is an absolute path.
const issues = args?.issues
if (!Array.isArray(issues) || issues.length === 0) throw new Error('args: { issues: [{ n, title, plan }] }')
if (issues.length > 5) throw new Error(`five issues is the cap, got ${issues.length}`)

const RULES = 'Read `.claude/skills/work-issues/lane.md` first: it holds the rules every stage of this batch works under.'
// CLAUDE.md, Workflow step 5: only a behaviour change in these paths, or a defect class, earns another review round.
const SENSITIVE = /^(packages\/core\/|src\/lib\/repository\.ts$|infra\/|\.github\/workflows\/)/
const REVIEW_CAP = 3
// Two issues in a row that could not merge point at the environment, not at the issues.
const FAILURES_IN_A_ROW = 2
const RESERVE = 150_000

const GATES = {
  type: 'array',
  description: 'every gate, once, with the exit code of its last run on the final tree',
  items: { type: 'object', required: ['name', 'exit'], properties: { name: { type: 'string' }, exit: { type: 'integer' }, output: { type: 'string', description: 'the failing lines, when exit is not 0' } } },
}
const IMPLEMENTED = {
  type: 'object',
  required: ['status', 'branch', 'claimed', 'criteria', 'gates'],
  properties: {
    status: { enum: ['ready', 'blocked'] },
    blocker: { type: 'string', description: 'what cannot be met or what the owner must decide, when blocked' },
    branch: { type: 'string' },
    claimed: { type: 'boolean', description: 'the card was moved to In progress' },
    redProof: { type: 'string', description: 'the sha of the failing-test commit and the line it failed on' },
    criteria: {
      type: 'array',
      description: 'one entry per acceptance criterion of the plan, in its order',
      items: { type: 'object', required: ['text', 'met', 'evidence'], properties: { text: { type: 'string' }, met: { type: 'boolean' }, evidence: { type: 'string', description: 'the test, command or browser reading that shows it, or what could not run' } } },
    },
    gates: GATES,
  },
}
const REVIEWED = {
  type: 'object',
  required: ['findings', 'defectClass'],
  properties: {
    findings: {
      type: 'array',
      items: {
        type: 'object',
        required: ['file', 'summary', 'failureScenario'],
        properties: { file: { type: 'string' }, line: { type: 'integer' }, summary: { type: 'string' }, failureScenario: { type: 'string', description: 'concrete input or state, and the wrong result it gives' }, replacement: { type: 'string', description: 'the suggested text, quoted, not applied' } },
      },
    },
    defectClass: { type: 'boolean', description: 'a finding is one instance of a mistake the diff is likely to repeat elsewhere' },
  },
}
const FIXED = {
  type: 'object',
  required: ['status', 'fixed', 'declined', 'behaviourFiles', 'gates'],
  properties: {
    status: { enum: ['ready', 'blocked'] },
    blocker: { type: 'string' },
    fixed: { type: 'array', items: { type: 'string' } },
    declined: { type: 'array', items: { type: 'object', required: ['summary', 'reason'], properties: { summary: { type: 'string' }, reason: { type: 'string' } } } },
    behaviourFiles: { type: 'array', items: { type: 'string' }, description: 'repo-relative files where a fix changed behaviour; not tests, comments or docs' },
    gates: GATES,
  },
}
const MERGED = {
  type: 'object',
  required: ['merged', 'gates'],
  properties: { merged: { type: 'boolean' }, sha: { type: 'string' }, reason: { type: 'string', description: 'why not, when merged is false' }, gates: GATES },
}
const PARKED = { type: 'object', required: ['branchKept', 'cardMoved', 'commented'], properties: { branchKept: { type: 'string' }, cardMoved: { type: 'boolean' }, commented: { type: 'boolean' } } }

// A gate is judged by its last run: a stage that fixed a failure and re-ran it may report both.
const gateKey = name => name.replace(/s*(.*)s*$/, '').replace(/^pnpms+/, '').trim()
const red = gates => [...new Map(gates.map(g => [gateKey(g.name), g])).values()].filter(g => g.exit !== 0).map(g => g.name)
const head = it => `Issue #${it.n} ("${it.title}"). Its approved plan, with the acceptance criteria: \`${it.plan}\`.`

const implementPrompt = (it, prev) => `${RULES}

You are the implementer. ${head(it)}

1. \`In progress\` must be empty before you claim${prev ? ` (a card for #${prev}, merged a moment ago, is the board catching up: read again after a short wait, it is not a holder)` : ''}. #${it.n} itself there is an earlier attempt of this stage that was cut off: see "A resumed stage" in the rules. Anything else there: return \`blocked\` naming it, having written nothing.
2. Claim: move the card to \`In progress\`, then \`git checkout dev && git pull --ff-only && git checkout -b <type>/<kebab-title>\`. The plan was written before earlier issues of this batch merged: re-read the files it names as they are now.
3. Steps 6 and 7 of \`.claude/skills/work-issue/SKILL.md\`: the failing test committed alone with its red output, then the change, then the gates and the browser checks the plan names.
4. Commit everything to the branch. Do not merge, push or tick the issue.

Report against every criterion of the plan.`

const reviewPrompt = (it, branch, round, earlier) => `${RULES}

You are the reviewer, round ${round}, and you did not write this code. ${head(it)} The work is on branch \`${branch}\`: read it with \`git diff dev...${branch}\` and \`git log dev..${branch}\`.

You are read-only, and that means the commands, not the intent: no \`git checkout\`, \`restore\`, \`stash\`, \`apply\`, \`add\` or \`commit\`, no edits. Read another ref with \`git show <ref>:<path>\`. Do not invoke the \`code-review\` skill: it forks and edits the tree. Quote a replacement; never apply it.

Look for what would make the merge wrong: a criterion the diff does not meet, a correctness bug, a test that would still pass without the change (the first commit on the branch should be the failing test), a broken invariant of \`CLAUDE.md\`, a line no plan item asks for. A finding needs a concrete failure scenario; style preferences and things the plan lists under "Not doing" are not findings. No findings is a valid answer.${earlier.length ? `\n\nAlready raised and declined, with the reason; do not raise again unless the reason is wrong:\n${earlier.map(d => `- ${d.summary} — ${d.reason}`).join('\n')}` : ''}`

const fixPrompt = (it, branch, findings) => `${RULES}

You are the fixer. ${head(it)} Check out \`${branch}\`. A reviewer raised the findings below. A finding is a claim: reproduce or measure each one before acting on it. Fix the ones that hold, each as its own commit; decline the others with the reason, in a sentence that can go into the squash body. Then the gates again.

${findings.map((f, i) => `${i + 1}. ${f.file}${f.line ? `:${f.line}` : ''} — ${f.summary}\n   Fails when: ${f.failureScenario}${f.replacement ? `\n   Suggested: ${f.replacement}` : ''}`).join('\n')}`

const mergePrompt = (it, branch, declined) => `${RULES}

You are the merger. ${head(it)} Branch \`${branch}\` passed review.

1. On the branch, run the gates yourself. Any red: return \`merged: false\` with the output, and change nothing.
2. Read the issue's comments (\`gh api repos/RomanKushyk/investment-tracker/issues/${it.n}/comments\`). A hold or a change of scope from the owner: return \`merged: false\` quoting it.
3. Step 9 of \`.claude/skills/work-issue/SKILL.md\`: tick the criteria in the issue body (edit the bytes with \`sed -b\`; the body may be CRLF), squash-merge into \`dev\`, push \`dev\`, delete the branch. The squash body says what and why, carries the plan's Research line${declined.length ? ', the declined findings below' : ''} and ends with \`Closes #${it.n}\`. No other issue number may follow a closing keyword (close, fix, resolve in any form).
4. End on \`dev\` with a clean tree, and report the squash sha.${declined.length ? `\n\nDeclined findings:\n${declined.map(d => `- ${d.summary} — ${d.reason}`).join('\n')}` : ''}`

const parkPrompt = (it, branch, why) => `${RULES}

Issue #${it.n} ("${it.title}") cannot be merged in this batch and is handed back to the owner. Reason: ${why}

1. ${branch ? `If the tree is dirty and \`${branch}\` is checked out, commit the leftovers there as \`wip: parked\`. ` : 'If the tree is dirty, report what is there; discard nothing. '}Check out \`dev\`. Keep the branch; delete nothing.
2. Comment on the issue: the reason above, word for word, and the branch that holds the work.
3. If the card is in \`In progress\`, move it back to \`Ready\`, so the next issue of the batch can be claimed.`

// A stage that did not return died on an API error, most often a usage limit the run could not wait out,
// or was stopped by the owner. Neither is the issue's fault: stop the batch with everything left as it is,
// so a resume after the reset re-runs that stage (a failed agent is not cached) and goes on.
const stopped = (it, stage, branch) => {
  log(`#${it.n} stopped at ${stage}: the stage did not return`)
  return { n: it.n, status: 'stopped', stage, branch: branch ?? null }
}

async function park(it, branch, why) {
  log(`#${it.n} parked: ${why}`)
  const p = await agent(parkPrompt(it, branch, why), { label: `park #${it.n}`, phase: 'Park', model: 'sonnet', effort: 'low', schema: PARKED })
  if (!p) return { ...stopped(it, 'park', branch), why }
  return { n: it.n, status: 'parked', why, branch: branch ?? null, cardMoved: p.cardMoved, commented: p.commented }
}

async function lane(it, prev) {
  const impl = await agent(implementPrompt(it, prev), { label: `implement #${it.n}`, phase: 'Implement', model: 'sonnet', schema: IMPLEMENTED })
  if (!impl) return stopped(it, 'implement', null)
  if (impl.status === 'blocked') return park(it, impl.branch, `blocked: ${impl.blocker ?? 'no reason given'}`)
  const unmet = impl.criteria.filter(c => !c.met)
  if (unmet.length) return park(it, impl.branch, `criteria not shown met: ${unmet.map(c => `${c.text} (${c.evidence})`).join('; ')}`)
  if (red(impl.gates).length) return park(it, impl.branch, `gates red: ${red(impl.gates).join(', ')}`)

  const declined = []
  let rounds = 0
  for (;;) {
    rounds++
    const rev = await agent(reviewPrompt(it, impl.branch, rounds, declined), { label: `review #${it.n} r${rounds}`, phase: 'Review', model: 'opus', schema: REVIEWED })
    if (!rev) return stopped(it, `review r${rounds}`, impl.branch)
    if (rev.findings.length === 0) break
    const fix = await agent(fixPrompt(it, impl.branch, rev.findings), { label: `fix #${it.n} r${rounds}`, phase: 'Fix', model: 'sonnet', schema: FIXED })
    if (!fix) return stopped(it, `fix r${rounds}`, impl.branch)
    if (fix.status === 'blocked') return park(it, impl.branch, `blocked in the fix: ${fix.blocker ?? 'no reason given'}`)
    if (red(fix.gates).length) return park(it, impl.branch, `gates red after the fix: ${red(fix.gates).join(', ')}`)
    declined.push(...fix.declined)
    if (!(rev.defectClass || fix.behaviourFiles.some(f => SENSITIVE.test(f)))) break
    if (rounds === REVIEW_CAP) return park(it, impl.branch, `a fourth review round is wanted: the branch is wrong. Root cause to be written here before a split or a redesign. Last findings: ${rev.findings.map(f => f.summary).join('; ')}`)
  }

  const m = await agent(mergePrompt(it, impl.branch, declined), { label: `merge #${it.n}`, phase: 'Merge', model: 'sonnet', effort: 'low', schema: MERGED })
  if (!m) return stopped(it, 'merge', impl.branch)
  if (!m.merged) return park(it, impl.branch, `not merged: ${m.reason ?? 'no reason given'}`)
  log(`#${it.n} merged as ${m.sha} after ${rounds} review round${rounds > 1 ? 's' : ''}`)
  return { n: it.n, status: 'merged', sha: m.sha, rounds, claimed: impl.claimed, declined }
}

const results = []
let failures = 0
let prev = null
for (const it of issues) {
  const stop = failures >= FAILURES_IN_A_ROW ? `${FAILURES_IN_A_ROW} issues in a row did not merge` : budget.total && budget.remaining() < RESERVE ? 'the token budget is nearly spent' : null
  if (stop) {
    log(`#${it.n} not started: ${stop}`)
    results.push({ n: it.n, status: 'not started', why: stop })
    continue
  }
  const r = await lane(it, prev)
  results.push(r)
  if (r.status === 'stopped') {
    // Starting the next issue would claim a second card while this one holds In progress.
    for (const rest of issues.slice(results.length)) results.push({ n: rest.n, status: 'not started', why: `the batch stopped at #${r.n}, ${r.stage}` })
    break
  }
  if (r.status === 'merged') { failures = 0; prev = it.n } else failures++
}
return results
