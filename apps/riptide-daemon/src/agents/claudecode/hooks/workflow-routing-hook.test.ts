import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { WORKFLOWS, workflowPhases } from '@humanlayer/schemas/effect/session/workflow-progression'
import type { TaskWorkflowType } from '@humanlayer/schemas/effect/taskconfiguration'
import { describe, expect, test } from 'vitest'

import { getWorkflowRoutingContext, getWorkflowRoutingSkillName, nextStepHint } from './workflow-routing-hook'

const SKILLS_DIRECTORY = join(import.meta.dirname, '../../../../../riptide-rpi-claude-plugin/skills')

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
				expect(getWorkflowRoutingContext(workflowType, timing, `rpi:${skill}`)).toContain(hint)
			}
		})

		test.each(skills)('%s gets the hint inside a worktree, whatever the timing', (skill) => {
			for (const timing of ['later', null] as const) {
				const context = getWorkflowRoutingContext(workflowType, timing, `rpi:${skill}`, true)
				expect(context).toContain(hint)
				expect(context).not.toContain('/rpi:setup-worktree')
			}
		})

		test.each(skills)('%s is left to its template when the worktree is set up later', (skill) => {
			expect(getWorkflowRoutingContext(workflowType, 'later', `rpi:${skill}`)).toBeNull()
			expect(getWorkflowRoutingContext(workflowType, null, `rpi:${skill}`)).toBeNull()
		})
	})
})

describe('workflow hand-offs that differ from the skill template', () => {
	test('name the task workflow’s next step', () => {
		const context = getWorkflowRoutingContext('prd_tdd', 'later', 'rpi:create-research')
		expect(context).toContain(nextStepHint('create-prd'))
	})

	test('apply to iterate skills', () => {
		expect(getWorkflowRoutingContext('prd_tdd', 'now', 'rpi:iterate-research')).toContain('/rpi:create-prd')
	})

	test('need the skill named with its plugin prefix', () => {
		expect(getWorkflowRoutingContext('prd_tdd', 'now', 'create-research')).toBeNull()
	})

	test('are left to the template when the workflow agrees with it', () => {
		for (const workflowType of ['rpi', 'outline_only', 'oneshot', 'freeform', null] as const) {
			expect(getWorkflowRoutingContext(workflowType, 'later', 'rpi:create-research')).toBeNull()
		}
		expect(getWorkflowRoutingContext('prd_tdd', 'later', 'rpi:create-prd')).toBeNull()
		expect(getWorkflowRoutingContext('prd_tdd', 'later', 'rpi:implement-outline')).toBeNull()
	})

	test('ignore other plugins', () => {
		expect(getWorkflowRoutingContext('prd_tdd', 'later', 'other:create-research')).toBeNull()
	})
})

describe('non-matching inputs return null', () => {
	test('null skillName returns null', () => {
		expect(getWorkflowRoutingContext('rpi', 'later', null)).toBeNull()
	})

	test('a skill at the end of the workflow returns null', () => {
		expect(getWorkflowRoutingContext('rpi', 'later', 'rpi:describe-pr')).toBeNull()
	})
})

describe('getWorkflowRoutingSkillName', () => {
	test('reads the skill from either input field', () => {
		expect(getWorkflowRoutingSkillName('Skill', { skill: 'rpi:create-plan' })).toBe('rpi:create-plan')
		expect(getWorkflowRoutingSkillName('skill', { name: 'rpi:create-plan' })).toBe('rpi:create-plan')
	})

	test('counts a bare name as the RPI skill', () => {
		expect(getWorkflowRoutingSkillName('Skill', { skill: 'Create-Research' })).toBe('rpi:create-research')
	})

	test('keeps other plugins and ignores other tools', () => {
		expect(getWorkflowRoutingSkillName('Skill', { skill: 'other:create-research' })).toBe('other:create-research')
		expect(getWorkflowRoutingSkillName('Read', { skill: 'rpi:create-plan' })).toBeNull()
	})
})
