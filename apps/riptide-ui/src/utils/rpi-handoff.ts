import { NextStepSuggestionSchema } from '@humanlayer/db/zodschemas/next-step'
import {
	numberedImplementationPhase,
	rpiAction,
	rpiLaunchAction,
	singlePhaseImplementationInstructions,
} from '@humanlayer/schemas/effect/session/rpi-action'
import { expectedRpiNextAction } from '@humanlayer/schemas/effect/session/workflow-progression'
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

export function handoffActionTitle(action: NonNullable<ReturnType<typeof rpiLaunchAction>>) {
	if (action.id === 'implement-outline' || action.id === 'implement-plan') {
		const phase = numberedImplementationPhase(action.instructions)
		if (phase) return `Implement Phase ${phase}`
	}
	return TITLES.get(action.id) ?? action.label.title
}

const workflowPhases = new Set<string>(RPI_SKILLS.map((skill) => skill.label.name))

export function workflowHandoffPhase(labels: unknown, invokedPhase: string | null): string | null {
	if (invokedPhase) return invokedPhase
	if (!Array.isArray(labels)) return null
	const phases = new Set<string>(
		labels.flatMap((label) =>
			typeof label?.name === 'string' && workflowPhases.has(label.name) ? [label.name] : [],
		),
	)
	return phases.size === 1 ? ([...phases][0]?.slice(4) ?? null) : null
}

export function iterationHandoff(labels: unknown, invokedPhase: string | null) {
	const phase = workflowHandoffPhase(labels, invokedPhase)
	return phase ? (PHASE_LABEL_TO_ITERATE_SLASH_COMMAND[`rpi:${phase}`] ?? null) : null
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

export function currentNextStep(raw: unknown) {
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

/** A manual advance is available even when the agent ended without a suggested action. */
export function manualDraftAdvance(phase: string | null, workflow: TaskWorkflowType, worktreeTiming: string | null) {
	if (!phase || phase === 'implementation' || !isStructuredTaskWorkflow(workflow)) return null
	const nextAction = expectedRpiNextAction(workflow, phase, worktreeTiming)
	return nextAction ? rpiLaunchAction(`/rpi:${nextAction}`) : null
}

type HandoffMessage = {
	id: string
	created_at: number | bigint | string
	role: string
	content: string | null
}

export function handoffNotes(input: {
	prompt?: string
	taskSlug?: string | null
	messages: readonly HandoffMessage[]
}) {
	const ordered = [...input.messages].sort(
		(a, b) => Number(b.created_at) - Number(a.created_at) || b.id.localeCompare(a.id),
	)
	const recent = (role: 'user' | 'assistant', limit: number) => {
		// Skip messages the agent injected as the user: expanded skill prompts, local command output, interruptions.
		const content = ordered
			.find((event) => event.role === role && event.content?.trim() && !isForkExcludedMessage(event.content))
			?.content?.trim()
		if (!content) return null
		return content.length > limit ? `${content.slice(0, limit).trimEnd()}…` : content
	}
	const request = recent('user', 800)
	const summary = recent('assistant', 1400)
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
