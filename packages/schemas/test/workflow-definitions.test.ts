import { describe, expect, it } from 'vitest'

import { RPI_SKILLS } from '../src/effect/session/rpi-action'
import {
	autoAdvancePolicy,
	isWorkflowType,
	nextPhaseLabel,
	WORKFLOW_ACTIONS,
	WORKFLOWS,
	workflowFirstAction,
	workflowPhases,
	workflowRedirect,
	workflowSkills,
} from '../src/effect/session/workflow-progression'
import { isStructuredTaskWorkflow, TASK_WORKFLOW_TYPES } from '../src/effect/taskconfiguration'

const skillIds = new Set(RPI_SKILLS.map((skill) => skill.skillId))

describe('workflow definitions', () => {
	it('define every stored workflow type', () => {
		expect(Object.keys(WORKFLOWS).sort()).toEqual([...TASK_WORKFLOW_TYPES].sort())
	})

	it('name only RPI skills', () => {
		for (const type of TASK_WORKFLOW_TYPES) {
			for (const phase of workflowPhases(type)) {
				for (const skill of [phase.create, phase.iterate, phase.implement]) {
					if (skill) expect(skillIds, `${type} ${skill}`).toContain(skill)
				}
			}
		}
		for (const action of WORKFLOW_ACTIONS) expect(skillIds).toContain(action)
	})

	it('give each phase of a workflow its own label', () => {
		for (const type of TASK_WORKFLOW_TYPES) {
			const labels = workflowPhases(type).map((phase) => phase.label)
			expect(new Set(labels).size, type).toBe(labels.length)
		}
	})

	it('include every iterate skill in the next-step vocabulary', () => {
		expect(WORKFLOW_ACTIONS).toEqual(expect.arrayContaining(['iterate-prd', 'iterate-tdd', 'setup-worktree']))
	})

	it('accept only stored workflow types', () => {
		expect(isWorkflowType('freeform')).toBe(true)
		expect(isWorkflowType('toString')).toBe(false)
		expect(isWorkflowType(null)).toBe(false)
		expect(workflowPhases('toString')).toEqual([])
	})

	it('mark guided workflows as structured', () => {
		expect(TASK_WORKFLOW_TYPES.filter(isStructuredTaskWorkflow)).toEqual([
			'rpi',
			'outline_only',
			'prd_tdd',
			'technical_design',
		])
	})

	it('start a task with its first phase', () => {
		expect(workflowFirstAction('outline_only')).toBe('create-research-questions')
		expect(workflowFirstAction('oneshot')).toBe('implement-plan')
		expect(workflowFirstAction('freeform')).toBeNull()
	})
})

describe('workflow hand-offs', () => {
	it('name the label a phase hands off to', () => {
		expect(nextPhaseLabel('prd_tdd', 'rpi:research', 'now')).toBe('rpi:design-prd')
		expect(nextPhaseLabel('outline_only', 'rpi:research', 'now')).toBe('rpi:design')
		expect(nextPhaseLabel('rpi', 'rpi:structure', 'later')).toBe('rpi:worktree-setup')
		expect(nextPhaseLabel('rpi', 'rpi:describe-pr', 'later')).toBeNull()
		expect(nextPhaseLabel('rpi', 'review', 'later')).toBeNull()
	})

	it('redirect the agent only where the workflow leaves the phase differently from its skill', () => {
		expect(workflowRedirect('prd_tdd', 'rpi:research', 'later')).toBe('create-prd')
		expect(workflowRedirect('outline_only', 'rpi:research', 'later')).toBeNull()
		expect(workflowRedirect('rpi', 'rpi:research', 'later')).toBeNull()
		expect(workflowRedirect('prd_tdd', 'rpi:design-prd', 'later')).toBeNull()
		expect(workflowRedirect('outline_only', 'rpi:worktree-setup', 'later')).toBeNull()
		expect(workflowRedirect('freeform', 'rpi:research', 'later')).toBeNull()
	})

	it('redirect the agent where the task sets its worktree up differently from the skill template', () => {
		expect(workflowRedirect('rpi', 'rpi:structure', 'later')).toBeNull()
		expect(workflowRedirect('rpi', 'rpi:structure', 'now')).toBe('implement-outline')
		expect(workflowRedirect('rpi', 'rpi:plan', 'never')).toBe('implement-plan')
		expect(workflowRedirect('outline_only', 'rpi:plan', 'now')).toBe('implement-plan')
		expect(workflowRedirect('freeform', 'rpi:structure', 'never')).toBe('implement-outline')
		expect(workflowRedirect(null, 'rpi:structure', 'now')).toBe('implement-outline')
		expect(workflowRedirect(null, 'rpi:structure', null)).toBeNull()
	})

	it('auto-advance a phase on its switch, wherever the task ran it', () => {
		expect(autoAdvancePolicy('prd_tdd', 'rpi:research')).toEqual({ switch: 'research', artifactType: 'research' })
		expect(autoAdvancePolicy('freeform', 'rpi:implementation')).toEqual({
			switch: 'implementation',
			artifactType: null,
		})
		expect(autoAdvancePolicy('outline_only', 'rpi:worktree-setup')).toEqual({
			switch: 'worktree',
			artifactType: null,
		})
		expect(autoAdvancePolicy('outline_only', 'rpi:structure')).toBeNull()
		expect(autoAdvancePolicy('outline_only', 'rpi:review')).toBeNull()
	})
})

describe('workflow skills', () => {
	it('cover every skill a workflow hands off to', () => {
		const all = new Set(TASK_WORKFLOW_TYPES.flatMap((workflow) => workflowSkills(workflow)))
		expect([...all].sort()).toEqual([...WORKFLOW_ACTIONS].sort())
	})

	it('include worktree setup where a phase can be built from', () => {
		expect(workflowSkills('technical_design')).toContain('setup-worktree')
		expect(workflowSkills('oneshot')).not.toContain('setup-worktree')
		expect(workflowSkills('freeform')).toEqual([])
	})
})
