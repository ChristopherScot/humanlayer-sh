import { describe, expect, it } from 'vitest'

import { getFirstSessionParams } from './auto-advance'

const task = { slug: 'add-a-flag', name: 'Add a flag', autoAdvanceQuestionsToResearch: true }

describe('getFirstSessionParams', () => {
	it('launches no session for a workflow that starts from the prompt', () => {
		expect(getFirstSessionParams({ ...task, workflow: 'freeform' })).toBeNull()
	})

	it("starts a guided workflow at its first phase's skill", () => {
		expect(getFirstSessionParams({ ...task, workflow: 'outline_only' })?.prompt).toBe(
			'use the rpi:create-research-questions skill for .humanlayer/tasks/add-a-flag',
		)
	})

	it('starts oneshot at implementation', () => {
		expect(getFirstSessionParams({ ...task, workflow: 'oneshot' })?.prompt).toContain('rpi:implement-plan')
	})
})
