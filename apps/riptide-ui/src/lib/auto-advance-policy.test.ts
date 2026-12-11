import { describe, expect, test } from 'vitest'

import { autoAdvanceTransition, findAutoAdvanceField } from './auto-advance-policy'

const labels = (...names: string[]) => names.map((name) => ({ name, title: name }))

describe('autoAdvanceTransition', () => {
	test('follows the task workflow from research', () => {
		expect(
			autoAdvanceTransition({ labels: labels('rpi:research'), workflow: 'prd_tdd', worktreeTiming: 'later' }),
		).toEqual({ field: 'auto_advance_research_to_design', targetLabel: 'rpi:design-prd', nextStepName: 'PRD' })
		expect(
			autoAdvanceTransition({
				labels: labels('rpi:research'),
				workflow: 'outline_only',
				worktreeTiming: 'later',
			}),
		).toMatchObject({ targetLabel: 'rpi:design' })
	})

	test('sends the outline where the resolver does, not to a plan', () => {
		expect(
			autoAdvanceTransition({
				labels: labels('rpi:structure'),
				workflow: 'outline_only',
				worktreeTiming: 'later',
			}),
		).toEqual({ field: null, targetLabel: 'rpi:worktree-setup', nextStepName: 'worktree setup' })
		expect(
			autoAdvanceTransition({ labels: labels('rpi:structure'), workflow: 'outline_only', worktreeTiming: 'now' }),
		).toMatchObject({ targetLabel: 'rpi:implementation' })
	})

	test('keeps implementation hand-offs for unstructured tasks', () => {
		expect(
			autoAdvanceTransition({
				labels: labels('rpi:implementation'),
				workflow: 'freeform',
				worktreeTiming: null,
			}),
		).toMatchObject({ field: 'auto_advance_implementation_to_pr', targetLabel: 'rpi:describe-pr' })
	})

	test('ignores sessions outside the workflow', () => {
		expect(
			autoAdvanceTransition({ labels: labels('rpi:describe-pr'), workflow: 'rpi', worktreeTiming: null }),
		).toBe(null)
		expect(autoAdvanceTransition({ labels: 'not labels', workflow: 'rpi', worktreeTiming: null })).toBeNull()
	})
})

describe('findAutoAdvanceField', () => {
	test('finds the switch for any phase that has one', () => {
		expect(findAutoAdvanceField(labels('rpi:research-questions'))).toBe('auto_advance_questions_to_research')
		expect(findAutoAdvanceField(labels('rpi:worktree-setup'))).toBe('auto_advance_worktree_to_implementation')
		expect(findAutoAdvanceField(labels('rpi:design', 'rpi:plan'))).toBe('auto_advance_plan_to_worktree')
		expect(findAutoAdvanceField(labels('rpi:structure'))).toBeNull()
	})
})
