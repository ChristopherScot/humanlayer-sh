import { describe, expect, test } from 'vitest'

import { workflowChoice, workflowUnavailableReason } from './host-workflows'

const oldDaemon = { isLocal: false, hostLabel: 'Build box', daemon: { capabilities: ['providerLogin'] } }

describe('workflowUnavailableReason', () => {
	test('names the host whose daemon needs an update', () => {
		expect(workflowUnavailableReason(oldDaemon, 'technical_design')).toBe(
			'Update the daemon on Build box to use this workflow',
		)
		expect(workflowUnavailableReason({ ...oldDaemon, isLocal: true }, 'technical_design')).toBe(
			'Update the daemon on this device to use this workflow',
		)
	})

	test('says nothing about a host no daemon has reported from', () => {
		expect(workflowUnavailableReason({ ...oldDaemon, daemon: null }, 'technical_design')).toBeNull()
		expect(workflowUnavailableReason(null, 'technical_design')).toBeNull()
	})
})

describe('workflowChoice', () => {
	test("a workflow the host can't run can't be picked", () => {
		expect(workflowChoice(oldDaemon, 'technical_design', false)).toEqual({
			unavailableReason: 'Update the daemon on Build box to use this workflow',
			disabled: true,
		})
	})

	test('the current choice stays selected and says why it cannot run', () => {
		expect(workflowChoice(oldDaemon, 'technical_design', true)).toEqual({
			unavailableReason: 'Update the daemon on Build box to use this workflow',
			disabled: false,
		})
	})

	test('a workflow the host runs is offered as usual', () => {
		expect(workflowChoice(oldDaemon, 'prd_tdd', false)).toEqual({ unavailableReason: null, disabled: false })
	})
})
