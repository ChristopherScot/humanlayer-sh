import { describe, expect, it } from 'vitest'

import { canIterateInNewSession, shouldOfferIterateInNewSession } from './iterate-in-new-session'

const session = {
	task_id: 'task',
	labels: ['rpi:research'],
	status: 'ready_for_input',
	context_window_tokens: 1_000_000,
	provider: 'anthropic',
	model: 'claude-haiku-5-5',
}

describe('iterating in a new session', () => {
	it('needs a task and an iterate command or iteration phase', () => {
		expect(canIterateInNewSession(session, '/rpi:iterate-research')).toBe(true)
		expect(canIterateInNewSession({ ...session, task_id: null }, '/rpi:iterate-research')).toBe(false)
		expect(canIterateInNewSession({ ...session, labels: [] }, null)).toBe(false)
	})

	it('is offered only when the agent is idle and past the context warning', () => {
		expect(shouldOfferIterateInNewSession(session, '/rpi:iterate-research')).toBe(true)
		expect(shouldOfferIterateInNewSession({ ...session, status: 'running' }, '/rpi:iterate-research')).toBe(false)
		expect(shouldOfferIterateInNewSession({ ...session, status: 'resuming' }, '/rpi:iterate-research')).toBe(false)
		expect(shouldOfferIterateInNewSession({ ...session, context_window_tokens: 10 }, '/rpi:iterate-research')).toBe(
			false,
		)
	})
})
