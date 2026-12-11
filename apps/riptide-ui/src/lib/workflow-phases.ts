import { workflowPhases } from '@humanlayer/schemas/effect/session/workflow-progression'
import {
	isStructuredTaskWorkflow,
	type TaskWorkflowType,
	type WorktreeTiming,
} from '@humanlayer/schemas/effect/taskconfiguration'
import type { WorkflowPhase } from '@humanlayer/ui/components/workflow-graph'

/** Short titles for the workflow graph, keyed by phase label. */
const PHASE_TITLES = new Map([
	['rpi:research-questions', 'questions'],
	['rpi:research', 'research'],
	['rpi:design', 'design'],
	['rpi:design-prd', 'PRD'],
	['rpi:design-tdd', 'TDD'],
	['rpi:design-system', 'system design'],
	['rpi:design-program', 'program design'],
	['rpi:structure', 'outline'],
	['rpi:plan', 'plan'],
	['rpi:implementation', 'implement'],
	['rpi:describe-pr', 'PR'],
])

export function phaseTitle(label: string) {
	return PHASE_TITLES.get(label) ?? label.replace(/^rpi:/, '')
}

const WORKTREE_PHASE: WorkflowPhase = { name: 'rpi:worktree-setup', title: 'worktree' }
const SYNTHETIC_WORKTREE_PHASE: WorkflowPhase = {
	name: 'worktree-setup',
	title: 'worktree',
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
