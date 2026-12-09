import { NextStepAiOutputSchema, type NextStepSuggestion } from '@humanlayer/db/zodschemas/next-step'
import { rpiLaunchAction } from '@humanlayer/schemas/effect/session/rpi-action'

/** Recognize the standalone command emitted by the RPI design discussion template. */
export function extractExplicitOutlineNextStep(message: string): NextStepSuggestion | undefined {
	return extractExplicitRpiNextStep(message, 'create-structure-outline')
}

/** Only accept an unambiguous fenced command for the current workflow edge. */
export function extractExplicitRpiNextStep(message: string, actionId: string): NextStepSuggestion | undefined {
	if (actionId === 'implement-outline' || actionId === 'implement-plan') {
		const worktree =
			/(?:^|\n)Worktree for [^\n]+ has been configured\. You can start implementation by running\s*```text\s*\n(use the rpi:[a-z-]+ skill for task \.humanlayer\/tasks\/[\w-]+)\s*\n```\s*\nin the (?:`([^\n`]+)`|([^\n]+)) directory(?:\.|\s|$)/i.exec(
				message,
			)
		const action = rpiLaunchAction(worktree?.[1] ?? '')
		const directory = (worktree?.[2] ?? worktree?.[3])?.trim()
		if (
			directory &&
			/^(?:~?\/)[^\n]+$/.test(directory) &&
			(action?.id === 'implement-outline' || action?.id === 'implement-plan')
		) {
			return explicitSuggestion(actionId, `use the rpi:${actionId} skill ${action.instructions}`, directory)
		}
	}
	let inNextSteps = false
	let nextStepsSeen = false
	let command: string | undefined
	let fence: { delimiter: string; lines?: string[] } | undefined

	for (const line of message.split(/\r?\n/)) {
		if (fence) {
			if (line.trimEnd().replace(/^ {0,3}/, '') === fence.delimiter) {
				if (fence.lines) {
					const candidate = fence.lines.join('\n').trim()
					const action = rpiLaunchAction(candidate)
					// The shared Research template uses the design command for both workflows.
					const genericResearchHandoff =
						actionId === 'create-prd' && action?.id === 'create-design-discussion'
					if (
						command ||
						!candidate.startsWith('/') ||
						!action ||
						action.instructions ||
						(action.id !== actionId && !genericResearchHandoff)
					)
						return undefined
					command = `/rpi:${actionId}`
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

	if (!command || fence?.lines) {
		return undefined
	}

	return explicitSuggestion(actionId, command)
}

function explicitSuggestion(actionId: string, command: string, suggestedDirectory?: string) {
	const extraction = NextStepAiOutputSchema.safeParse({
		type: 'next_step_found',
		nextStepPrompt: command,
		nextStepSummary:
			actionId === 'create-structure-outline' ? 'Create structure outline' : actionId.replaceAll('-', ' '),
		nextStepType: actionId,
		taskReference: '',
		suggestedDirectory,
	})
	return extraction.success ? { parsedAt: Date.now(), extraction: extraction.data } : undefined
}
