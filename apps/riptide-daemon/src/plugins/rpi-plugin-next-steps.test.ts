import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { extractExplicitRpiNextStep } from '@humanlayer/ai/extract-next-step/effect'
import {
	expectedRpiNextAction,
	WORKFLOWS,
	workflowPhases,
} from '@humanlayer/schemas/effect/session/workflow-progression'
import type { TaskWorkflowType } from '@humanlayer/schemas/effect/taskconfiguration'
import { describe, expect, test } from 'vitest'

const SKILLS = join(import.meta.dirname, '..', '..', '..', 'riptide-rpi-claude-plugin', 'skills')

/** The next steps a skill's final answer suggests for a task whose worktree is set up later. */
function suggestedNextSteps(skill: string) {
	const references = join(SKILLS, skill, 'references')
	const files = readdirSync(references).filter(
		(file) => file.includes('final_answer') && !file.includes('in_worktree') && !file.includes('disabled'),
	)
	return new Set(
		files.flatMap((file) =>
			[...readFileSync(join(references, file), 'utf8').matchAll(/\/rpi:([a-z-]+)/g)].map((match) => match[1]),
		),
	)
}

// The daemon only redirects the agent where a task's workflow leaves a phase differently from the
// first workflow that lists it, so each skill's template must suggest that workflow's hand-off.
describe('RPI skill templates', () => {
	test.each(['outline', 'plan'])('offers a PR after the final %s phase', (kind) => {
		const template = readFileSync(
			join(SKILLS, `implement-${kind}`, 'references', `implement_${kind}_final_answer.md`),
			'utf8',
		)
		expect(extractExplicitRpiNextStep(template, 'describe-pr')?.extraction).toMatchObject({
			type: 'next_step_found',
			nextStepPrompt: '/rpi:describe-pr',
		})
	})

	const seen = new Set<string>()
	const cases = (Object.keys(WORKFLOWS) as TaskWorkflowType[]).flatMap((workflow) =>
		workflowPhases(workflow).flatMap((phase) => {
			if (seen.has(phase.label)) return []
			seen.add(phase.label)
			const next = expectedRpiNextAction(workflow, phase.label.slice('rpi:'.length), 'later')
			return [phase.create, phase.iterate].flatMap((skill) => (skill && next ? [{ workflow, skill, next }] : []))
		}),
	)

	test.each(cases)('$skill suggests what $workflow does next', ({ skill, next }) => {
		for (const suggested of suggestedNextSteps(skill)) expect(suggested).toBe(next)
	})
})
