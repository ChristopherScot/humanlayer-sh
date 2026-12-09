import { describe, expect, it } from 'vitest'

import { extractExplicitOutlineNextStep, extractExplicitRpiNextStep } from './explicit-outline-next-step'

describe('extractExplicitOutlineNextStep', () => {
	const nextSteps = '### Next Steps\n\nUse the button below or start a new session with this command:\n'
	const outline = '```text\n/rpi:create-structure-outline\n```'

	it('creates the outline suggestion from the RPI design completion message', () => {
		expect(
			extractExplicitOutlineNextStep(
				`All design questions are settled.\n\n${nextSteps}${outline}\n\n---\n\nSee the design document.`,
			),
		).toMatchObject({
			extraction: {
				type: 'next_step_found',
				nextStepPrompt: '/rpi:create-structure-outline',
				nextStepType: 'create-structure-outline',
			},
		})
	})

	it('offers implementation only when it matches the expected workflow action', () => {
		const reply = nextSteps + outline.replace('create-structure-outline', 'implement-outline')
		expect(extractExplicitRpiNextStep(reply, 'implement-outline')).toMatchObject({
			extraction: { nextStepType: 'implement-outline' },
		})
		expect(extractExplicitRpiNextStep(reply, 'setup-worktree')).toBeUndefined()
	})

	it('routes generic research completion to PRD in the PRD/TDD workflow', () => {
		const reply = nextSteps + outline.replace('create-structure-outline', 'create-design-discussion')
		expect(extractExplicitRpiNextStep(reply, 'create-prd')).toMatchObject({
			extraction: { nextStepPrompt: '/rpi:create-prd', nextStepType: 'create-prd' },
		})
	})

	it.each(['implement-outline', 'implement-plan'])('uses worktree evidence for the %s action', (action) => {
		const reply =
			'Worktree for this task has been configured. You can start implementation by running\n' +
			'```text\nuse the rpi:implement-outline skill for task .humanlayer/tasks/feature\n```\nin the `/workspace/feature` directory.'
		expect(extractExplicitRpiNextStep(reply, action)).toMatchObject({
			extraction: {
				nextStepPrompt: `use the rpi:${action} skill for task .humanlayer/tasks/feature`,
				nextStepType: action,
				suggestedDirectory: '/workspace/feature',
			},
		})
	})

	it.each([
		['command outside Next Steps', `## Examples\n${outline}`],
		['heading inside another fence', `~~~~\n${nextSteps}${outline}\n~~~~`],
		['command after the next section', `${nextSteps}## Examples\n${outline}`],
		['multiple Next Steps sections', `${nextSteps}${outline}\n${nextSteps}${outline}`],
		['multiple choices', nextSteps + outline + '\n```text\n/rpi:implement-plan\n```'],
		['custom command arguments', `${nextSteps}${outline.replace('outline', 'outline ./other-task')}`],
		['an unfinished fence', `${nextSteps}${outline.slice(0, -3)}`],
	])('leaves %s to the existing extractor', (_case, message) => {
		expect(extractExplicitOutlineNextStep(message)).toBeUndefined()
	})
})
