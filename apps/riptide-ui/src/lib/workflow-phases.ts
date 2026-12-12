import { phaseNames } from '@humanlayer/schemas/effect/session/phase-catalog'
import { workflowPhases } from '@humanlayer/schemas/effect/session/workflow-progression'
import {
	isStructuredTaskWorkflow,
	type TaskWorkflowType,
	type WorktreeTiming,
} from '@humanlayer/schemas/effect/taskconfiguration'
import type { WorkflowPhase } from '@humanlayer/ui/components/workflow-graph'

/** The phase's short title, as the workflow graph shows it. */
export function phaseTitle(label: string) {
	return phaseNames(label).short
}

const WORKTREE_PHASE: WorkflowPhase = { name: 'rpi:worktree-setup', title: phaseTitle('rpi:worktree-setup') }
const SYNTHETIC_WORKTREE_PHASE: WorkflowPhase = {
	name: 'worktree-setup',
	title: phaseTitle('rpi:worktree-setup'),
	synthetic: true,
}

export function getWorkflowPhases(
	workflowType: TaskWorkflowType | null,
	worktreeTiming: WorktreeTiming | null,
): WorkflowPhase[] {
	if (!workflowType) return []

	const basePhases = workflowPhases(workflowType).map(
		({ label }): WorkflowPhase => ({ name: label, title: phaseTitle(label) }),
	)
	if (basePhases.length === 0) return []
	const effectiveWorktreeTiming = worktreeTiming ?? 'later'

	if (effectiveWorktreeTiming === 'now') {
		return [SYNTHETIC_WORKTREE_PHASE, ...basePhases]
	}

	if (effectiveWorktreeTiming === 'later' && isStructuredTaskWorkflow(workflowType)) {
		const implementationIndex = basePhases.findIndex((phase) => phase.name === 'rpi:implementation')
		if (implementationIndex === -1) return basePhases

		return [...basePhases.slice(0, implementationIndex), WORKTREE_PHASE, ...basePhases.slice(implementationIndex)]
	}

	return basePhases
}
