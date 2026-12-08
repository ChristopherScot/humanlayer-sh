import { describe, expect, it } from 'vitest'

import { extractExplicitOutlineNextStep } from './explicit-outline-next-step'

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
