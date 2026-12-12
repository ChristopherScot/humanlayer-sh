import { describe, expect, it } from 'vitest'

import {
	rpiActionFromSkillTool,
	rpiLaunchAction,
	usesSinglePhaseImplementation,
} from '../src/effect/session/rpi-action'
import { expectedRpiNextAction, rpiNextActions } from '../src/effect/session/workflow-progression'

describe('RPI launch actions', () => {
	it('resolves the exact action and label from an explicit leading command or skill instruction', () => {
		expect(rpiLaunchAction('/rpi:iterate-outline Revise the checks')).toMatchObject({
			name: 'rpi:iterate-structure-outline',
			label: { name: 'rpi:structure', title: 'structure' },
			instructions: 'Revise the checks',
		})
		expect(rpiLaunchAction('use the rpi:describe-pr skill')).toMatchObject({
			label: { name: 'rpi:describe-pr', title: 'describe-pr' },
		})
		expect(rpiLaunchAction('Should we try /rpi:describe-pr?')).toBeNull()
		expect(rpiLaunchAction('/rpi:describe-pr-alternatives')).toBeNull()
	})

	it('recognizes bare and qualified RPI Skill evidence while excluding other plugins', () => {
		expect(rpiActionFromSkillTool('Skill', '{"skill":"create-plan"}')?.id).toBe('create-plan')
		expect(rpiActionFromSkillTool('skill', { skill: '', name: 'rpi:iterate-outline' })?.id).toBe(
			'iterate-structure-outline',
		)
		expect(rpiActionFromSkillTool('Skill', { skill: 'another-plugin:create-plan' })).toBeNull()
	})

	it('observes the task workflow and worktree timing', () => {
		expect(expectedRpiNextAction('outline_only', 'research', 'now')).toBe('create-design-discussion')
		expect(expectedRpiNextAction('prd_tdd', 'research', 'now')).toBe('create-prd')
		expect(expectedRpiNextAction('prd_tdd', 'design-prd', 'now')).toBe('create-tdd')
		expect(expectedRpiNextAction('outline_only', 'structure', 'later')).toBe('setup-worktree')
		expect(expectedRpiNextAction('outline_only', 'worktree-setup', 'later')).toBe('implement-outline')
		expect(expectedRpiNextAction('rpi', 'worktree-setup', 'later')).toBe('implement-plan')
	})

	it('lets a phase pull request hand back to the next phase', () => {
		expect(rpiNextActions('outline_only', 'implementation', 'now')).toEqual(['describe-pr'])
		expect(rpiNextActions('outline_only', 'describe-pr', 'now')).toEqual(['implement-outline'])
		expect(rpiNextActions('rpi', 'describe-pr', 'later')).toEqual(['implement-plan', 'implement-outline'])
		expect(expectedRpiNextAction('outline_only', 'describe-pr', 'now')).toBeNull()
	})

	it('identifies a scoped implementation regardless of title', () => {
		expect(usesSinglePhaseImplementation('use the rpi:implement-outline skill\n\nImplement Phase 2 only.')).toBe(
			true,
		)
		expect(usesSinglePhaseImplementation('/rpi:implement-outline Implement the next incomplete phase only.')).toBe(
			true,
		)
		expect(usesSinglePhaseImplementation('/rpi:implement-outline Implement all phases.')).toBe(false)
	})
})
