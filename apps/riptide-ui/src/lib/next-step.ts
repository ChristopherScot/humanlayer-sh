import type { Session } from '@humanlayer/db/tables/sessions'
import type { Task } from '@humanlayer/db/tables/tasks'
import { RPI_SKILLS } from '@humanlayer/ui/constants/rpi-skills'

import { useExistingSessionForNextStep } from '@/hooks/live-queries/useExistingSessionForNextStep'
import {
	firstFoundNextStep,
	handoffActionTitle,
	manualDraftAdvance,
	phaseRepeatsInTask,
	workflowHandoffLabel,
} from '@/utils/rpi-handoff'

export type NextStep = {
	/**
	 * Who proposed the step: the agent's own suggestion, or the workflow's next phase, offered when
	 * the agent ended without a suggestion. A workflow step is only offered if the phase is complete.
	 */
	source: 'agent' | 'workflow'
	/** What the next session does, as a short imperative ("Write the plan"). */
	action: string
	/** The slash command the new session starts with, when the step is an RPI skill. */
	command: string | null
	/** The label the new session gets, used to find a session that already started. */
	targetLabel: string | null
	/** The full first message for the new session. */
	prompt: string
	suggestedDirectory: string | null
}

const ACTIONS = {
	'create-research-questions': 'Write the research questions',
	'iterate-research-questions': 'Revise the research questions',
	'create-research': 'Research the codebase',
	'iterate-research': 'Revise the research',
	'create-design-discussion': 'Discuss the design',
	'iterate-design-discussion': 'Revise the design',
	'create-prd': 'Write the PRD',
	'iterate-prd': 'Revise the PRD',
	'create-tdd': 'Write the technical design',
	'iterate-tdd': 'Revise the technical design',
	'create-system-design': 'Write the system design',
	'iterate-system-design': 'Revise the system design',
	'create-program-design': 'Write the program design',
	'iterate-program-design': 'Revise the program design',
	'create-structure-outline': 'Outline the changes',
	'iterate-structure-outline': 'Revise the outline',
	'create-plan': 'Write the plan',
	'iterate-plan': 'Revise the plan',
	'setup-worktree': 'Set up the worktree',
	'implement-plan': 'Implement the plan',
	'implement-outline': 'Implement the outline',
	'iterate-implementation': 'Revise the implementation',
	'describe-pr': 'Describe the pull request',
}

/** The next step the agent suggested at the end of a session, or null. */
export function parseNextStep(raw: unknown): NextStep | null {
	const step = firstFoundNextStep(raw)
	if (!step) return null
	const skill = RPI_SKILLS.find((entry) => entry.skillId === step.nextStepType)
	const command = skill ? `/${skill.name}` : null
	return {
		source: 'agent',
		action:
			(step.nextStepType in ACTIONS ? ACTIONS[step.nextStepType as keyof typeof ACTIONS] : null) ??
			step.nextStepSummary,
		command,
		targetLabel: skill?.label.name ?? null,
		prompt: firstMessage(step.nextStepPrompt, skill?.name ?? null),
		suggestedDirectory: step.suggestedDirectory ?? null,
	}
}

/**
 * The prompt as a skill instruction: "/rpi:create-plan for X" becomes "use the rpi:create-plan skill for X".
 * The agent then calls the Skill tool, which is what labels the session with its phase. A typed slash
 * command is expanded by the agent without that call, so the session would get no phase. The composer
 * and the old UI send skills the same way.
 */
function firstMessage(prompt: string, skillName: string | null): string {
	const text = prompt.trim()
	if (!skillName) return text
	const instruction = `use the ${skillName} skill`
	if (text.toLowerCase().startsWith(instruction)) return text
	const command = `/${skillName}`
	const afterCommand = text.slice(command.length)
	if (text.startsWith(command) && (afterCommand === '' || /^\s/.test(afterCommand)))
		return `${instruction} ${afterCommand.trim()}`.trim()
	// Some other slash command: leave it as the agent wrote it.
	if (text.startsWith('/')) return text
	return `${instruction} ${text}`
}

export type NextStepInput = {
	session: Pick<Session, 'status' | 'labels' | 'next_step_suggestions'>
	task: Pick<Task, 'workflow_type' | 'worktree_timing'>
	/** The session label of the RPI skill the session invoked last, from `getLatestInvokedRpiLabel`. */
	invokedLabel: string | null
	hasPendingApprovals: boolean
}

/**
 * What comes after this session: the agent's suggestion when it made one, otherwise the workflow's
 * next phase while the session waits for input with nothing to approve. Both UIs render this, so the
 * rule for when a step is offered lives here.
 */
export function resolveNextStep({ session, task, invokedLabel, hasPendingApprovals }: NextStepInput): NextStep | null {
	const suggested = parseNextStep(session.next_step_suggestions)
	if (suggested) return suggested
	if (session.status !== 'ready_for_input' || hasPendingApprovals) return null
	const action = manualDraftAdvance(
		workflowHandoffLabel(session.labels, invokedLabel),
		task.workflow_type,
		task.worktree_timing,
	)
	if (!action) return null
	return {
		source: 'workflow',
		action: handoffActionTitle(action),
		command: `/${action.name}`,
		targetLabel: action.label.name,
		prompt: '',
		suggestedDirectory: null,
	}
}

/**
 * The resolved next step and the session that already started it, if any. The step stays null until
 * that lookup has loaded, so neither UI offers a draft for a phase that is already running.
 */
export function useNextStep(input: NextStepInput & { session: Pick<Session, 'id' | 'task_id' | 'created_at'> }): {
	step: NextStep | null
	siblingSessionId: string | null
} {
	const step = resolveNextStep(input)
	const target = step?.targetLabel && !phaseRepeatsInTask(step.targetLabel) ? step.targetLabel : null
	const sibling = useExistingSessionForNextStep(
		input.session.task_id,
		target,
		input.session.created_at,
		input.session.id,
	)
	if (target && !sibling.isReady) return { step: null, siblingSessionId: null }
	return { step, siblingSessionId: target ? sibling.siblingSessionId : null }
}
