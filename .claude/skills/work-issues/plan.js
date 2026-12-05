export const meta = {
  name: 'work-issues-plan',
  description: 'Read-only: one plan per picked issue, two planners at a time, written to the scratch directory for the owner to approve',
  phases: [{ title: 'Plan', detail: 'readiness, exploration, research and a plan file per issue', model: 'opus' }],
}

// args: { scratch: absolute path, issues: [{ n, title }] } — at most five, in pick order.
const { scratch, issues } = args
if (!scratch || !Array.isArray(issues) || issues.length === 0) throw new Error('args: { scratch, issues: [{ n, title }] }')
if (issues.length > 5) throw new Error(`five issues is the cap, got ${issues.length}`)

const PLAN = {
  type: 'object',
  required: ['ready', 'summary', 'files', 'ui', 'needsAws', 'questions'],
  properties: {
    ready: { type: 'boolean', description: 'every readiness item of Step 2 passed' },
    readinessFailure: { type: 'string', description: 'the failed item and the finding, when ready is false' },
    summary: { type: 'string', description: 'the plan in two or three sentences' },
    files: { type: 'array', items: { type: 'string' }, description: 'repo-relative paths the plan will change' },
    ui: { type: 'boolean', description: 'a criterion needs a browser check' },
    needsAws: { type: 'boolean', description: 'a verification needs a live AWS session or the dev API' },
    questions: {
      type: 'array',
      description: 'what only the owner can settle; empty when the plan is complete',
      items: {
        type: 'object',
        required: ['question', 'options'],
        properties: {
          question: { type: 'string' },
          options: { type: 'array', items: { type: 'string' }, description: 'each option with the source it was researched against' },
        },
      },
    },
  },
}

const prompt = it => `Plan GitHub issue #${it.n} ("${it.title}") of this repository. You write a plan; you change nothing else.

Follow \`.claude/skills/work-issue/SKILL.md\`, Steps 2 to 4, with three differences:
- No plan mode and no \`AskUserQuestion\`. An open choice is researched as Step 4.2 says and, if only the owner can settle it, returned in \`questions\` with the researched options. The plan then says what it does under each option.
- Step 2's readiness check ends your work when an item fails: return \`ready: false\` and the finding, and write no plan.
- One more readiness item, read before any exploring: **unattended**. The plan will be carried out with nobody to answer. A criterion that needs the owner during the work — a design session, a signature on renders, a ruling, a brief — fails it, whatever the title says: return \`ready: false\`, naming the criterion.
- Step 3 is read-only: report a dirty tree or a candidate branch in the plan, touch neither.

Save the issue body to \`${scratch}/${it.n}.md\` and write the plan, in the format of Step 4.4, to \`${scratch}/plan-${it.n}.md\`. Copy the acceptance criteria into the plan word for word, numbered, so later stages can report against them. An implementer on a smaller model will follow this plan without you: name files, functions and the exact check for each item rather than intentions.

The repository is read-only for you: no edits, no git writes, no board or issue writes. Other planners are reading it at the same time.`

// Files two plans both change. The lanes run in order, so this is not a conflict; it tells the owner which later plan was written against code an earlier one will have moved.
function overlapsOf(plans) {
  const overlaps = []
  for (let a = 0; a < plans.length; a++)
    for (let b = a + 1; b < plans.length; b++) {
      const shared = plans[a].files.filter(f => plans[b].files.includes(f))
      if (shared.length) overlaps.push({ first: plans[a].n, then: plans[b].n, files: shared })
    }
  return overlaps
}

phase('Plan')
const plans = []
// Two at a time: planning is read-heavy and safe to overlap, but five Opus explorers at once is the burst the batch exists to avoid.
for (let i = 0; i < issues.length; i += 2) {
  const pair = issues.slice(i, i + 2)
  const out = await parallel(pair.map(it => () => agent(prompt(it), { label: `plan #${it.n}`, phase: 'Plan', model: 'opus', schema: PLAN })))
  pair.forEach((it, k) => out[k] && plans.push({ ...it, plan: `${scratch}/plan-${it.n}.md`, ...out[k] }))
  // A planner that did not return died on an API error, most often a usage limit: no verdict on its issue.
  // Stop, so a resume after the reset plans it and the rest, the finished planners coming back from cache.
  const lost = pair.filter((_, k) => !out[k]).map(it => it.n)
  if (lost.length) {
    log(`stopped: the planner of ${lost.map(n => `#${n}`).join(', ')} did not return`)
    return { plans, overlaps: overlapsOf(plans), stopped: { lost, notStarted: issues.slice(i + 2).map(it => it.n) } }
  }
  log(`${plans.length}/${issues.length} planned`)
}

return { plans, overlaps: overlapsOf(plans) }
