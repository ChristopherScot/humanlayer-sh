import { NextStepSuggestionSchema } from '@humanlayer/db/zodschemas/next-step'
import {
	numberedImplementationPhase,
	rpiAction,
	rpiLaunchAction,
	singlePhaseImplementationInstructions,
} from '@humanlayer/schemas/effect/session/rpi-action'
import { nextPhaseAction } from '@humanlayer/schemas/effect/session/workflow-progression'
import { isStructuredTaskWorkflow, type TaskWorkflowType } from '@humanlayer/schemas/effect/taskconfiguration'
import { PHASE_LABEL_TO_ITERATE_SLASH_COMMAND, RPI_SKILLS } from '@humanlayer/ui/constants/rpi-skills'

import { isForkExcludedMessage } from './sidebar-transforms'

const TITLES = new Map([
	['create-research-questions', 'Write research questions'],
	['iterate-research-questions', 'Revise research questions'],
	['create-research', 'Research the codebase'],
	['iterate-research', 'Revise research'],
	['create-design-discussion', 'Discuss the design'],
	['iterate-design-discussion', 'Revise design'],
	['create-prd', 'Write PRD'],
	['iterate-prd', 'Revise PRD'],
	['create-tdd', 'Write technical design'],
	['iterate-tdd', 'Revise technical design'],
	['create-system-design', 'Write system design'],
	['iterate-system-design', 'Revise system design'],
	['create-program-design', 'Write program design'],
	['iterate-program-design', 'Revise program design'],
	['create-structure-outline', 'Outline the changes'],
	['iterate-structure-outline', 'Revise outline'],
	['create-plan', 'Write plan'],
	['iterate-plan', 'Revise plan'],
	['setup-worktree', 'Set up worktree'],
	['implement-plan', 'Implement plan'],
	['implement-outline', 'Implement outline'],
	['iterate-implementation', 'Revise implementation'],
	['describe-pr', 'Prepare pull request'],
])

/** An RPI action as a hand-off starts it: the skill, its session label, and the instructions after the command. */
export type RpiLaunchAction = NonNullable<ReturnType<typeof rpiLaunchAction>>

/** The display title of an RPI action, by its id (`create-plan`); undefined for an unknown id. */
export function rpiActionTitle(actionId: string): string | undefined {
	return TITLES.get(actionId)
}

export function handoffActionTitle(action: RpiLaunchAction) {
	if (action.id === 'implement-outline' || action.id === 'implement-plan') {
		const phase = numberedImplementationPhase(action.instructions)
		if (phase) return `Implement Phase ${phase}`
	}
	return rpiActionTitle(action.id) ?? action.label.title
}

const workflowPhaseLabels = new Set<string>(RPI_SKILLS.map((skill) => skill.label.name))

const iterationPhaseLabels = new Set(Object.keys(PHASE_LABEL_TO_ITERATE_SLASH_COMMAND))

/**
 * Implementation and its pull request run once per outline or plan phase, so a task can hold several
 * sessions with these labels, and an existing one doesn't mean the next phase already started.
 */
const REPEATING_PHASE_LABELS = new Set(['rpi:implementation', 'rpi:describe-pr'])

/** Whether a task may hold more than one session with this phase label. */
export function phaseRepeatsInTask(label: string) {
	return REPEATING_PHASE_LABELS.has(label)
}

/**
 * The phase label (for example `rpi:structure`) a session is in: the RPI skill it invoked last, or else
 * its only label among `candidates`. Null when the session has none or several.
 */
function sessionPhaseLabel(labels: unknown, invokedLabel: string | null, candidates: ReadonlySet<string>) {
	if (invokedLabel) return invokedLabel
	if (!Array.isArray(labels)) return null
	const matches = new Set<string>(
		labels.flatMap((label) => (typeof label?.name === 'string' && candidates.has(label.name) ? [label.name] : [])),
	)
	return matches.size === 1 ? ([...matches][0] ?? null) : null
}

/** The workflow phase label a finished session hands off from. See `sessionPhaseLabel`. */
export function workflowHandoffLabel(labels: unknown, invokedLabel: string | null) {
	return sessionPhaseLabel(labels, invokedLabel, workflowPhaseLabels)
}

/** The slash command that revises the session's phase in a new session, or null when the phase has none. */
export function iterationHandoff(labels: unknown, invokedLabel: string | null) {
	const label = sessionPhaseLabel(labels, invokedLabel, iterationPhaseLabels)
	return label ? (PHASE_LABEL_TO_ITERATE_SLASH_COMMAND[label] ?? null) : null
}

export function hasIterationPhase(labels: unknown) {
	return (
		Array.isArray(labels) &&
		labels.some(
			(label) =>
				typeof label?.name === 'string' && Object.hasOwn(PHASE_LABEL_TO_ITERATE_SLASH_COMMAND, label.name),
		)
	)
}

export function nextStepDraftPrompt(command: string | undefined, prompt: string) {
	const action = command ? rpiAction(command.slice(1)) : null
	const instructions = rpiLaunchAction(prompt)?.instructions ?? prompt
	if (action?.id !== 'implement-outline' && action?.id !== 'implement-plan') return instructions
	// The draft must make broad implementation an explicit choice. A user can edit the
	// phase number to continue after a completed phase or remove this to run a group.
	const scope = singlePhaseImplementationInstructions(numberedImplementationPhase(instructions))
	const previousSuggestion = instructions
		? `\n\nPrior suggestion for reference. Keep the scope above if it differs from this suggestion:\n${instructions}`
		: ''
	return `${scope}${previousSuggestion}`
}

type DraftSearch = (typeof import('@/routes/_app/sessions/draft').Route)['types']['fullSearchSchema']

export function handoffDraftSearch(input: {
	action?: string | null
	sourceSessionId?: string
	taskId?: string | null
	hostId?: string | null
	workingDirectory?: string | null
	permissionsMode?: DraftSearch['permissionsMode'] | null
	prompt?: string
	intent: 'iterate' | 'advance'
}): DraftSearch {
	const slashCommand = input.action ?? undefined
	return {
		slashCommand,
		prompt: input.intent === 'advance' ? nextStepDraftPrompt(slashCommand, input.prompt ?? '') : input.prompt,
		workflowHandoff: input.intent === 'iterate' || Boolean(slashCommand),
		sourceSessionId: input.sourceSessionId,
		taskId: input.taskId ?? undefined,
		hostId: input.hostId || undefined,
		workingDirectory: input.workingDirectory ?? undefined,
		permissionsMode: input.permissionsMode ?? undefined,
		updateTaskDir: true,
	}
}

/**
 * The agent's suggested next step: the first suggestion, when the extractor found one. Electric may
 * deliver the JSON column as a string, so both shapes parse. Null for anything else.
 */
export function agentSuggestedNextStep(raw: unknown) {
	let values: unknown = raw
	if (typeof raw === 'string') {
		try {
			values = JSON.parse(raw)
		} catch {
			return null
		}
	}
	if (!Array.isArray(values)) return null
	const parsed = NextStepSuggestionSchema.safeParse(values[0])
	return parsed.success && parsed.data.extraction.type === 'next_step_found' ? parsed.data.extraction : null
}

/**
 * The workflow's next action after the phase with label `phaseLabel`, offered when the agent ended
 * without suggesting one. Null for a session with no phase, for unstructured workflows, and at the
 * workflow's end.
 */
export function workflowNextAction(
	phaseLabel: string | null,
	workflow: TaskWorkflowType,
	worktreeTiming: string | null,
): RpiLaunchAction | null {
	if (!phaseLabel || !isStructuredTaskWorkflow(workflow)) return null
	const action = nextPhaseAction(workflow, phaseLabel, worktreeTiming)
	// A workflow step comes from the phase graph, not from typed text, so it carries no instructions.
	return action ? { ...action, instructions: '' } : null
}

/** Whether a message can be quoted in hand-off notes: not empty, and not a message the agent injected as the user. */
export function isHandoffExcerpt(role: 'user' | 'assistant', content: string | null) {
	return Boolean(content?.trim()) && (role === 'assistant' || !isForkExcludedMessage(content))
}

/**
 * The first prompt of a hand-off draft: the action's own prompt, a pointer to the task's artifacts, and
 * the source session's last user message and assistant update quoted as background, each trimmed.
 */
export function handoffNotes(input: {
	prompt?: string
	taskSlug?: string | null
	userMessage?: string | null
	assistantUpdate?: string | null
}) {
	const excerpt = (text: string | null | undefined, limit: number) => {
		const content = text?.trim()
		if (!content) return null
		return content.length > limit ? `${content.slice(0, limit).trimEnd()}…` : content
	}
	const request = excerpt(input.userMessage, 800)
	const summary = excerpt(input.assistantUpdate, 1400)
	const quote = (text: string) =>
		text
			.split('\n')
			.map((line) => `> ${line}`)
			.join('\n')
	return [
		input.prompt?.trim(),
		input.taskSlug
			? `Review the current artifacts in .humanlayer/tasks/${input.taskSlug} before making changes.`
			: null,
		request || summary
			? 'Previous session excerpts are background. Follow the selected workflow action and current instructions above.'
			: null,
		request ? `Last user message:\n${quote(request)}` : null,
		summary ? `Last assistant update:\n${quote(summary)}` : null,
	]
		.filter(Boolean)
		.join('\n\n')
}
