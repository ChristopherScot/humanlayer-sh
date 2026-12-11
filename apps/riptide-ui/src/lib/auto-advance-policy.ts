import {
	AUTO_ADVANCE_SWITCHES,
	type AutoAdvanceSwitch,
	autoAdvancePolicy,
	homeAutoAdvancePolicy,
	nextPhaseLabel,
} from '@humanlayer/schemas/effect/session/workflow-progression'

type AutoAdvanceField = (typeof AUTO_ADVANCE_SWITCHES)[AutoAdvanceSwitch]['column']
type AutoAdvanceSettingsKey = {
	[S in AutoAdvanceSwitch as (typeof AUTO_ADVANCE_SWITCHES)[S]['column']]: (typeof AUTO_ADVANCE_SWITCHES)[S]['setting']
}

/** What each phase is called when a session hands off to it, keyed by the phase's label. */
const NEXT_STEP_NAMES = new Map([
	['rpi:research', 'research'],
	['rpi:design', 'design'],
	['rpi:design-prd', 'PRD'],
	['rpi:design-tdd', 'TDD'],
	['rpi:design-system', 'system design'],
	['rpi:design-program', 'program design'],
	['rpi:structure', 'structure outline'],
	['rpi:plan', 'plan'],
	['rpi:worktree-setup', 'worktree setup'],
	['rpi:implementation', 'implementation'],
	['rpi:describe-pr', 'PR description'],
])

export const AUTO_ADVANCE_FIELD_TO_SETTINGS_KEY = Object.fromEntries(
	Object.values(AUTO_ADVANCE_SWITCHES).map(({ column, setting }) => [column, setting]),
) as AutoAdvanceSettingsKey

function labelNames(labels: unknown): string[] {
	if (!Array.isArray(labels)) return []
	return labels.flatMap((label) => (typeof label?.name === 'string' ? [label.name] : []))
}

/**
 * Where a session hands off to in its task's workflow, and the switch that lets it do so on its
 * own. A phase without a switch still names its next phase, so the next session can be found.
 */
export function autoAdvanceTransition(input: {
	labels: unknown
	workflow: string | null | undefined
	worktreeTiming: string | null | undefined
}) {
	const workflow = input.workflow ?? 'rpi'
	const timing = input.worktreeTiming ?? null
	for (const label of labelNames(input.labels)) {
		const policy = autoAdvancePolicy(workflow, label)
		const targetLabel = nextPhaseLabel(workflow, label, timing)
		if (!policy && !targetLabel) continue
		return {
			field: policy ? AUTO_ADVANCE_SWITCHES[policy.switch].column : null,
			targetLabel,
			nextStepName: targetLabel ? (NEXT_STEP_NAMES.get(targetLabel) ?? targetLabel.replace(/^rpi:/, '')) : null,
		}
	}
	return null
}

/** The task column that would auto-advance a session with these labels, in any workflow. */
export function findAutoAdvanceField(labels: unknown): AutoAdvanceField | null {
	for (const label of labelNames(labels)) {
		const policy = homeAutoAdvancePolicy(label)
		if (policy) return AUTO_ADVANCE_SWITCHES[policy.switch].column
	}
	return null
}
