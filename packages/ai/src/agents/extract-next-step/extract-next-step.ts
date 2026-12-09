import type { LanguageModelV3 } from '@ai-sdk/provider'
import { NEXT_STEP_TYPES, type NextStepAiOutput, type NextStepSuggestion } from '@humanlayer/db/zodschemas/next-step'
import { rpiAction } from '@humanlayer/schemas/effect/session/rpi-action'
import { generateText, Output } from 'ai'
import z from 'zod/v4'

import { resolveModel } from '../../providers'

const EXTRACTION_PROMPT = `You are extracting a "next step" prompt from a coding assistant's message.

Look for a code block that contains a prompt suggesting the user run a skill. The code block should reference a skill name like "create-research", "implement-plan", "setup-worktree", "describe-pr", etc.

If found, set found=true and extract:
- nextStepPrompt: The EXACT full text inside the code block (preserve whitespace and newlines exactly)
- nextStepSummary: A short button label in format "skill: task-ref" (e.g., "plan: ll-31-feature", "research: eng-1234"). Use the skill type without "create-" or "iterate-" prefix, and truncate the task reference if needed.
- nextStepType: The skill name referenced in the prompt
- taskReference: The task/ticket identifier if mentioned (e.g., "ll-31-feature-name", "eng-1234-description", "task 12345")
- suggestedDirectory: ONLY extract this if the message explicitly tells the user to run the prompt IN or FROM a specific directory. Look for patterns like:
  * "in ~/wt/project-name" or "in /path/to/dir"
  * "from ~/wt/project-name" or "from /path/to/dir"
  * "start a new session in DIRECTORY"
  * "run PROMPT from DIRECTORY"

  DO NOT extract a directory from:
  * Task paths like "thoughts/tasks/..." or "rpi/tasks/..." - these are task references, NOT directories to run commands in
  * File paths ending in .md, .ts, .json, etc.
  * The skill prompt itself (the code block content) - the "for thoughts/tasks/xxx" part is the task reference
  * References to where files were saved or fetched

If NOT found (no code block with a skill prompt, or just an open-ended question without a specific prompt), set found=false with a reason.

The skill types are:
{skillTypes}
- rpi:describe-pr: For generating PR descriptions after implementation is complete
- other: Any other skill or unrecognized type

Message to analyze:
---
{messageContent}
---`

// Flat schema that Anthropic can handle (no discriminated union)
const ExtractionSchema = z.object({
	found: z.boolean().describe('Whether a next step was found'),
	reason: z.string().optional().describe('Why no next step was found (when found=false)'),
	nextStepPrompt: z.string().optional().describe('The full prompt text from the code block'),
	nextStepSummary: z.string().optional().describe('Short button label in format "skill: task-ref"'),
	nextStepType: z.string().optional().describe('The RPI skill name'),
	taskReference: z.string().optional().describe('Task identifier'),
	suggestedDirectory: z.string().optional().describe('Directory to run the prompt in'),
})

type ExtractionResult = z.infer<typeof ExtractionSchema>

const SKILL_TYPES = NEXT_STEP_TYPES.map((type) => `rpi:${type}`)
	.filter((type) => type !== 'rpi:describe-pr' && type !== 'rpi:other')
	.join(', ')

function normalizeSkillType(value: string | undefined): string {
	if (!value) return 'other'
	let normalized = value.toLowerCase().trim()
	if (normalized.startsWith('rpi:')) {
		normalized = normalized.slice('rpi:'.length)
	}
	const canonical = rpiAction(`rpi:${normalized}`)?.id ?? normalized
	return NEXT_STEP_TYPES.includes(canonical) ? canonical : 'other'
}

export async function extractNextStep(
	messageContent: string,
	{ model = resolveModel('haiku') }: { model?: LanguageModelV3 } = {},
): Promise<NextStepSuggestion> {
	const parsedAt = Date.now()

	try {
		const prompt = EXTRACTION_PROMPT.replace('{skillTypes}', `- ${SKILL_TYPES}`).replace(
			'{messageContent}',
			messageContent,
		)

		const { output } = await generateText({
			model,
			maxRetries: 0,
			prompt,
			output: Output.object({
				schema: ExtractionSchema,
			}),
			providerOptions: { openai: { strictJsonSchema: false } },
		})

		const result = output as ExtractionResult

		// Transform flat output to discriminated union
		const extraction: NextStepAiOutput = result.found
			? {
					type: 'next_step_found',
					nextStepPrompt: result.nextStepPrompt ?? '',
					nextStepSummary: result.nextStepSummary ?? '',
					nextStepType: normalizeSkillType(result.nextStepType),
					taskReference: result.taskReference ?? '',
					suggestedDirectory: result.suggestedDirectory,
				}
			: {
					type: 'no_next_step',
					reason: result.reason ?? 'No next step found',
				}

		return {
			parsedAt,
			extraction,
		}
	} catch (error) {
		return {
			parsedAt,
			extraction: { type: 'no_next_step', reason: 'Extraction failed' },
			extractionError: error instanceof Error ? error.message : 'Unknown error',
		}
	}
}
