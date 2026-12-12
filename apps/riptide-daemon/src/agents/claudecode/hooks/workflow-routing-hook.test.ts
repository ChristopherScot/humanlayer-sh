import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { rpiAction } from '@humanlayer/schemas/effect/session/rpi-action'
import { WORKFLOWS, workflowPhases } from '@humanlayer/schemas/effect/session/workflow-progression'
import type { TaskWorkflowType, WorktreeTiming } from '@humanlayer/schemas/effect/taskconfiguration'
import { describe, expect, test } from 'vitest'

import { getWorkflowRoutingContext, nextStepHint } from './workflow-routing-hook'

const SKILLS_DIRECTORY = join(import.meta.dirname, '../../../../../riptide-rpi-claude-plugin/skills')

/** Hook context after loading the skill with this exact name. */
function routingContext(
	workflowType: TaskWorkflowType | null,
	timing: WorktreeTiming | null,
	skillName: string,
	isInWorktree = false,
) {
	return getWorkflowRoutingContext(workflowType, timing, rpiAction(skillName), isInWorktree)
}

const workflowTypes: Array<TaskWorkflowType | null> = [...(Object.keys(WORKFLOWS) as TaskWorkflowType[]), null]

/** Phases implementation can start from, each with the skills that write and revise it. */
const implementablePhases = [
	...new Map(
		workflowTypes
			.flatMap((workflow) => workflowPhases(workflow))
			.filter((phase) => phase.implement)
			.map((phase) => [phase.label, phase]),
	).values(),
]

describe.each(implementablePhases)('$label skills', ({ create, iterate, implement }) => {
	const skills = [create, iterate].filter((skill): skill is string => skill !== null)
	const hint = nextStepHint(implement!)

	test.each(skills)('%s recognises the hint to implement without worktree setup', (skill) => {
		const instructions = readFileSync(join(SKILLS_DIRECTORY, skill, 'SKILL.md'), 'utf8').toLowerCase()
		expect(instructions).toContain(`hook context says ${hint.toLowerCase()}`)
	})

	describe.each(workflowTypes)('in %s tasks', (workflowType) => {
		test.each(skills)('%s gets the hint when the task sets no worktree up', (skill) => {
			for (const timing of ['now', 'never'] as const) {
				expect(routingContext(workflowType, timing, `rpi:${skill}`)).toContain(hint)
			}
		})

		test.each(skills)('%s gets the hint inside a worktree, whatever the timing', (skill) => {
			for (const timing of ['later', null] as const) {
				const context = routingContext(workflowType, timing, `rpi:${skill}`, true)
				expect(context).toContain(hint)
				expect(context).not.toContain('/rpi:setup-worktree')
			}
		})

		test.each(skills)('%s is left to its template when the worktree is set up later', (skill) => {
			expect(routingContext(workflowType, 'later', `rpi:${skill}`)).toBeNull()
			expect(routingContext(workflowType, null, `rpi:${skill}`)).toBeNull()
		})
	})
})

describe('workflow hand-offs that differ from the skill template', () => {
	test('name the task workflow’s next step', () => {
		const context = routingContext('prd_tdd', 'later', 'rpi:create-research')
		expect(context).toContain(nextStepHint('create-prd'))
	})

	test('apply to iterate skills', () => {
		expect(routingContext('prd_tdd', 'now', 'rpi:iterate-research')).toContain('/rpi:create-prd')
	})

	test('are left to the template when the workflow agrees with it', () => {
		for (const workflowType of ['rpi', 'outline_only', 'oneshot', 'freeform', null] as const) {
			expect(routingContext(workflowType, 'later', 'rpi:create-research')).toBeNull()
		}
		expect(routingContext('prd_tdd', 'later', 'rpi:create-prd')).toBeNull()
		expect(routingContext('prd_tdd', 'later', 'rpi:implement-outline')).toBeNull()
	})

	test('ignore other plugins', () => {
		expect(routingContext('prd_tdd', 'later', 'other:create-research')).toBeNull()
	})
})

describe('non-matching inputs return null', () => {
	test('a tool call that loaded no RPI skill returns null', () => {
		expect(getWorkflowRoutingContext('rpi', 'later', null)).toBeNull()
	})

	test('a skill at the end of the workflow returns null', () => {
		expect(routingContext('rpi', 'later', 'rpi:describe-pr')).toBeNull()
	})
})
