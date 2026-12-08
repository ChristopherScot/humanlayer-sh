import type { NextStepSuggestion } from '@humanlayer/db/zodschemas/next-step'

const outlineCommand = '/rpi:create-structure-outline'

/** Recognize the standalone command emitted by the RPI design discussion template. */
export function extractExplicitOutlineNextStep(message: string): NextStepSuggestion | undefined {
	let inNextSteps = false
	let nextStepsSeen = false
	let foundOutline = false
	let fence: { delimiter: string; lines?: string[] } | undefined

	for (const line of message.split(/\r?\n/)) {
		if (fence) {
			if (line.trimEnd().replace(/^ {0,3}/, '') === fence.delimiter) {
				if (fence.lines) {
					if (foundOutline || fence.lines.join('\n').trim() !== outlineCommand) {
						return undefined
					}
					foundOutline = true
				}
				fence = undefined
			} else {
				fence.lines?.push(line)
			}
			continue
		}

		const openingFence = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line)
		const delimiter = openingFence?.[1]
		if (delimiter) {
			const language = openingFence[2]?.trim() ?? ''
			if (inNextSteps && language !== '' && language !== 'text') {
				return undefined
			}
			fence = { delimiter, lines: inNextSteps ? [] : undefined }
			continue
		}

		if (/^ {0,3}#{1,6}[ \t]+Next Steps[ \t]*$/i.test(line)) {
			if (nextStepsSeen) {
				return undefined
			}
			inNextSteps = true
			nextStepsSeen = true
		} else if (/^ {0,3}(?:#{1,6}[ \t]|-{3,}[ \t]*$)/.test(line)) {
			inNextSteps = false
		}
	}

	if (!foundOutline || fence?.lines) {
		return undefined
	}

	return {
		parsedAt: Date.now(),
		extraction: {
			type: 'next_step_found',
			nextStepPrompt: outlineCommand,
			nextStepSummary: 'Create structure outline',
			nextStepType: 'create-structure-outline',
			taskReference: '',
		},
	}
}
