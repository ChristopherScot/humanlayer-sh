import type { TaskWorkflowType } from '../taskconfiguration/task-configuration'
import { phaseDocumentType } from './phase-catalog'
import { rpiAction } from './rpi-action'

/**
 * The task's auto-advance switches, named for the phase they hand off from. Each maps to one
 * column on tasks and task_user_settings. The set is closed: a new workflow reuses these switches
 * (research hands off on the research switch whatever comes next), and a phase without one never
 * auto-advances.
 */
export const AUTO_ADVANCE_SWITCHES = {
	questions: { column: 'auto_advance_questions_to_research', setting: 'autoAdvanceQuestionsToResearch' },
	research: { column: 'auto_advance_research_to_design', setting: 'autoAdvanceResearchToDesign' },
	plan: { column: 'auto_advance_plan_to_worktree', setting: 'autoAdvancePlanToWorktree' },
	worktree: { column: 'auto_advance_worktree_to_implementation', setting: 'autoAdvanceWorktreeToImplementation' },
	implementation: { column: 'auto_advance_implementation_to_pr', setting: 'autoAdvanceImplementationToPr' },
} as const
export type AutoAdvanceSwitch = keyof typeof AUTO_ADVANCE_SWITCHES

/** One step of a workflow, named by the skills that run it. Skill ids are RPI skill ids without the `rpi:` prefix. */
export interface WorkflowPhaseDefinition {
	/** Starts the phase. Its session label is the phase's label. */
	readonly create: string
	/** Revises the phase's artifact in a new session. */
	readonly iterate: string | null
	/** Builds from this phase's artifact. Set on phases implementation can start from. */
	readonly implement?: string
	/**
	 * Lets the phase hand off on its own: the switch that allows it, and what proves the phase
	 * finished. `document`: a write of the phase's document (see `phase-catalog`). `next-step`: the
	 * agent's next-step suggestion.
	 */
	readonly autoAdvance?: { readonly switch: AutoAdvanceSwitch; readonly finishedBy: 'document' | 'next-step' }
}

export interface WorkflowDefinition {
	/** What every screen calls the workflow, in sentence case. Screens may restyle it, not reword it. */
	readonly displayName: string
	/** Guided: the task moves through its phases. Unstructured workflows list only the phases they launch. */
	readonly structured: boolean
	readonly phases: readonly WorkflowPhaseDefinition[]
}

const QUESTIONS: WorkflowPhaseDefinition = {
	create: 'create-research-questions',
	iterate: 'iterate-research-questions',
	autoAdvance: { switch: 'questions', finishedBy: 'document' },
}
const RESEARCH: WorkflowPhaseDefinition = {
	create: 'create-research',
	iterate: 'iterate-research',
	autoAdvance: { switch: 'research', finishedBy: 'document' },
}
const DESIGN: WorkflowPhaseDefinition = { create: 'create-design-discussion', iterate: 'iterate-design-discussion' }
const PRD: WorkflowPhaseDefinition = { create: 'create-prd', iterate: 'iterate-prd' }
const TDD: WorkflowPhaseDefinition = { create: 'create-tdd', iterate: 'iterate-tdd' }
const SYSTEM_DESIGN: WorkflowPhaseDefinition = { create: 'create-system-design', iterate: 'iterate-system-design' }
const PROGRAM_DESIGN: WorkflowPhaseDefinition = { create: 'create-program-design', iterate: 'iterate-program-design' }
const OUTLINE: WorkflowPhaseDefinition = {
	create: 'create-structure-outline',
	iterate: 'iterate-structure-outline',
	implement: 'implement-outline',
}
const PLAN: WorkflowPhaseDefinition = {
	create: 'create-plan',
	iterate: 'iterate-plan',
	implement: 'implement-plan',
	autoAdvance: { switch: 'plan', finishedBy: 'next-step' },
}
const IMPLEMENT_OUTLINE: WorkflowPhaseDefinition = {
	create: 'implement-outline',
	iterate: 'iterate-implementation',
	autoAdvance: { switch: 'implementation', finishedBy: 'next-step' },
}
const IMPLEMENT_PLAN: WorkflowPhaseDefinition = { ...IMPLEMENT_OUTLINE, create: 'implement-plan' }
const PR: WorkflowPhaseDefinition = { create: 'describe-pr', iterate: null }
/**
 * Not listed in any workflow: it comes before implementation when the task sets its worktree up
 * later, and leads to the skill that builds from the workflow's last implementable phase.
 */
const WORKTREE_SETUP: WorkflowPhaseDefinition = {
	create: 'setup-worktree',
	iterate: null,
	autoAdvance: { switch: 'worktree', finishedBy: 'next-step' },
}

/**
 * Every workflow a task can use. A new workflow is one entry here, a place in
 * `PHASE_HOME_PRECEDENCE`, plus its skills. A new phase is also an entry in `phase-catalog` and its
 * skills' entries in `RPI_SKILLS`, with their hand-off wordings.
 */
export const WORKFLOWS: Readonly<Record<TaskWorkflowType, WorkflowDefinition>> = {
	rpi: {
		displayName: 'RPI (legacy)',
		structured: true,
		phases: [QUESTIONS, RESEARCH, DESIGN, OUTLINE, PLAN, IMPLEMENT_PLAN, PR],
	},
	outline_only: {
		displayName: 'RPI',
		structured: true,
		phases: [QUESTIONS, RESEARCH, DESIGN, OUTLINE, IMPLEMENT_OUTLINE, PR],
	},
	prd_tdd: {
		displayName: 'PRD / TDD',
		structured: true,
		phases: [QUESTIONS, RESEARCH, PRD, TDD, OUTLINE, IMPLEMENT_OUTLINE, PR],
	},
	technical_design: {
		displayName: 'Technical design',
		structured: true,
		phases: [QUESTIONS, RESEARCH, SYSTEM_DESIGN, PROGRAM_DESIGN, OUTLINE, IMPLEMENT_OUTLINE, PR],
	},
	oneshot: { displayName: 'Oneshot', structured: false, phases: [IMPLEMENT_PLAN, PR] },
	freeform: { displayName: 'Freeform', structured: false, phases: [] },
}

/**
 * When a session runs a phase its task's workflow does not list, the phase resolves through the
 * first workflow here that lists it: the phase's home. A skill's final-answer template suggests
 * its home's hand-off, and the daemon tells the agent when the task's workflow differs
 * (`workflowRedirect`). `rpi` comes first because most templates were written for it. Position
 * only matters for phases more than one workflow lists.
 */
const PHASE_HOME_PRECEDENCE = [
	'rpi',
	'outline_only',
	'prd_tdd',
	'technical_design',
	'oneshot',
	'freeform',
] as const satisfies readonly TaskWorkflowType[]

/** Fails to compile until every workflow has a place in `PHASE_HOME_PRECEDENCE`. */
const everyWorkflowRanked: [Exclude<TaskWorkflowType, (typeof PHASE_HOME_PRECEDENCE)[number]>] extends [never]
	? true
	: never = true
void everyWorkflowRanked

const WORKFLOW_ORDER: readonly TaskWorkflowType[] = PHASE_HOME_PRECEDENCE

/** The workflow's name for people. A value that is not a known workflow is shown as stored. */
export function workflowDisplayName(type: string): string {
	return isWorkflowType(type) ? WORKFLOWS[type].displayName : type
}

export interface WorkflowPhase extends WorkflowPhaseDefinition {
	/** Stored session label, e.g. `rpi:design-prd`. */
	readonly label: string
}

function phaseLabel(phase: WorkflowPhaseDefinition) {
	const label = rpiAction(`rpi:${phase.create}`)?.label.name
	if (!label) throw new Error(`Workflow phase skill rpi:${phase.create} is not an RPI skill`)
	if (phase.autoAdvance?.finishedBy === 'document' && !phaseDocumentType(label)) {
		throw new Error(`Workflow phase ${label} finishes on its document but writes none`)
	}
	return label
}

const labelledPhases = new Map(
	WORKFLOW_ORDER.map((type) => [
		type,
		WORKFLOWS[type].phases.map((phase): WorkflowPhase => ({ ...phase, label: phaseLabel(phase) })),
	]),
)

export function isWorkflowType(value: unknown): value is TaskWorkflowType {
	return typeof value === 'string' && Object.hasOwn(WORKFLOWS, value)
}

/** The phases a workflow moves through, with their labels. Unknown stored values have none. */
export function workflowPhases(workflow: string | null | undefined): readonly WorkflowPhase[] {
	return isWorkflowType(workflow) ? (labelledPhases.get(workflow) ?? []) : []
}

/** The skill a new task's first session runs, or null when the task starts from its prompt. */
export function workflowFirstAction(workflow: TaskWorkflowType): string | null {
	return workflowPhases(workflow)[0]?.create ?? null
}

/** The skills that write, revise and build from a phase. */
function phaseSkills(phase: WorkflowPhaseDefinition): string[] {
	return [phase.create, phase.iterate, phase.implement].filter((skill): skill is string => typeof skill === 'string')
}

/** Every skill a workflow hands off to, for next-step extraction. */
export const WORKFLOW_ACTIONS: readonly string[] = [
	...new Set([...labelledPhases.values()].flat().flatMap(phaseSkills).concat(WORKTREE_SETUP.create)),
]

/**
 * Every skill a task in the workflow may run, worktree setup included when a phase can be built
 * from. A host can run the workflow only when it has all of them.
 */
export function workflowSkills(workflow: TaskWorkflowType): readonly string[] {
	const phases = workflowPhases(workflow)
	const setup = phases.some((phase) => phase.implement) ? [WORKTREE_SETUP.create] : []
	return [...new Set([...phases.flatMap(phaseSkills), ...setup])]
}

type Located = { phases: readonly WorkflowPhase[]; index: number; own: boolean }

/**
 * Find a phase in the task's workflow or, when someone ran a skill the workflow does not list,
 * in its home workflow (see `PHASE_HOME_PRECEDENCE`). Unknown and unstructured workflows resolve
 * the same way.
 */
function locate(workflow: string | null, label: string): Located | null {
	const own = workflowPhases(workflow).findIndex((phase) => phase.label === label)
	if (own !== -1) return { phases: workflowPhases(workflow), index: own, own: true }
	const home = homeWorkflow(label)
	if (!home) return null
	const phases = workflowPhases(home)
	return { phases, index: phases.findIndex((phase) => phase.label === label), own: false }
}

/** The workflow a phase resolves through when the task's own workflow does not list it. */
function homeWorkflow(label: string) {
	return WORKFLOW_ORDER.find((type) => workflowPhases(type).some((phase) => phase.label === label)) ?? null
}

const worktreeSetupPhase: WorkflowPhase = { ...WORKTREE_SETUP, label: phaseLabel(WORKTREE_SETUP) }

function phaseAt(workflow: string | null, label: string): WorkflowPhase | undefined {
	if (label === worktreeSetupPhase.label) return worktreeSetupPhase
	const located = locate(workflow, label)
	return located ? located.phases[located.index] : undefined
}

/** What worktree setup leads to: the skill that builds from the workflow's last implementable phase. */
function implementAfterWorktree(workflow: string) {
	for (const type of [workflow, ...WORKFLOW_ORDER]) {
		const implement = [...workflowPhases(type)].reverse().find((phase) => phase.implement)?.implement
		if (implement) return implement
	}
	return null
}

/** Every skill that implements a phase of the workflow, starting with the one its pull request follows. */
function implementActions(workflow: string) {
	const phases = workflowPhases(workflow)
	const implementation = phases.find((phase) => phase.label === 'rpi:implementation')
	const actions = [implementation?.create, ...phases.map((phase) => phase.implement)]
	return [...new Set(actions.filter((action) => action != null))]
}

function setsUpWorktreeFirst(worktreeTiming: string | null) {
	return (worktreeTiming ?? 'later') === 'later'
}

/** Forward actions for guided workflows. Iteration is a separate, same-phase action. */
export function expectedRpiNextAction(workflow: string, phase: string, worktreeTiming: string | null) {
	// Worktree setup has no place in a workflow's list, so its successor is found, not looked up.
	if (`rpi:${phase}` === worktreeSetupPhase.label) return implementAfterWorktree(workflow)
	const located = locate(workflow, `rpi:${phase}`)
	if (!located) return null
	const current = located.phases[located.index]
	if (current?.implement) return setsUpWorktreeFirst(worktreeTiming) ? 'setup-worktree' : current.implement
	return located.phases[located.index + 1]?.create ?? null
}

/**
 * Every action that may follow a phase, the expected one first. A phase implementation can start
 * from always allows it, since a worktree may already exist. When the task's own next phase can
 * also be implemented from, starting it is allowed too: that is how rpi offers a plan after the
 * outline.
 */
export function rpiNextActions(workflow: string, phase: string, worktreeTiming: string | null) {
	// A pull request covers one phase, so it can hand back to the next one. The edge stays out of
	// expectedRpiNextAction because only the agent knows whether phases remain.
	if (phase === PR.create) return implementActions(workflow)
	const expected = expectedRpiNextAction(workflow, phase, worktreeTiming)
	if (!expected) return []
	const located = locate(workflow, `rpi:${phase}`)
	const current = located?.phases[located.index]
	if (!located || !current?.implement) return [expected]
	const valid = new Set([expected, current.implement])
	const next = located.phases[located.index + 1]
	if (located.own && next?.implement) valid.add(next.create)
	return [...valid]
}

/**
 * The worktree timing a skill's final-answer template assumes. A template picks another answer
 * only when it can see the task differs: from the git directory, or from the daemon's hint.
 */
const TEMPLATE_WORKTREE_TIMING = 'later'

/**
 * The next action, when the task leaves a phase differently from what the phase's skill suggests
 * on its own. A skill's template was written for its phase's home workflow (see
 * `PHASE_HOME_PRECEDENCE`) with the worktree set up later, so only a different workflow or timing
 * needs telling. A task without a known workflow runs the phase as its home does.
 */
export function workflowRedirect(workflow: string | null, label: string, worktreeTiming: string | null) {
	const home = homeWorkflow(label)
	if (!home) return null
	const phase = label.slice('rpi:'.length)
	const expected = expectedRpiNextAction(workflow ?? home, phase, worktreeTiming)
	const suggested = expectedRpiNextAction(home, phase, TEMPLATE_WORKTREE_TIMING)
	return expected && expected !== suggested ? expected : null
}

/** How a session with this label auto-advances in the workflow: its switch and completion evidence. */
export function autoAdvancePolicy(workflow: string, label: string) {
	return phasePolicy(phaseAt(workflow, label))
}

/** How a session with this label auto-advances in its phase's home workflow, whatever the task's workflow. */
export function homeAutoAdvancePolicy(label: string) {
	return phasePolicy(phaseAt(homeWorkflow(label), label))
}

function phasePolicy(phase: WorkflowPhase | undefined) {
	if (!phase?.autoAdvance) return null
	const { switch: autoAdvanceSwitch, finishedBy } = phase.autoAdvance
	return {
		switch: autoAdvanceSwitch,
		artifactType: finishedBy === 'document' ? phaseDocumentType(phase.label) : null,
	}
}

/**
 * The action that follows the phase with session label `label` (for example `rpi:structure`), or null
 * at the end of the workflow or for a label that is not an RPI phase.
 */
export function nextPhaseAction(workflow: string, label: string, worktreeTiming: string | null) {
	const next = label.startsWith('rpi:') ? expectedRpiNextAction(workflow, label.slice(4), worktreeTiming) : null
	return next ? rpiAction(`rpi:${next}`) : null
}

/** The label of the session a phase hands off to, or null at the end of the workflow. */
export function nextPhaseLabel(workflow: string, label: string, worktreeTiming: string | null) {
	return nextPhaseAction(workflow, label, worktreeTiming)?.label.name ?? null
}
