import { describe, expect, test } from 'vitest'

import { expectedRpiNextAction, rpiNextActions } from '../src/effect/session/workflow-progression'
import matrix from './fixtures/workflow-progression-matrix.json'

// The fixture was generated from the resolver before it was rebuilt on workflow definitions. Its
// describe-pr rows were changed by hand when a pull request began handing back to the next phase.
// The PR rows cover every workflow and worktree timing, including unknown stored values.
describe('workflow resolver matrix', () => {
	const cases = Object.entries(matrix).map(([key, value]) => {
		const [workflow = '', phase = '', timing = ''] = key.split(' ')
		return { workflow, phase, timing: timing === 'null' ? null : timing, ...value }
	})

	test.each(cases)('$workflow $phase $timing', ({ workflow, phase, timing, expected, allowed }) => {
		expect(expectedRpiNextAction(workflow, phase, timing)).toBe(expected)
		expect(rpiNextActions(workflow, phase, timing)).toEqual(allowed)
	})
})
