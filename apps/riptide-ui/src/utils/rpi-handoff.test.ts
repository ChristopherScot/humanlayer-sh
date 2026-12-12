import { rpiLaunchAction } from '@humanlayer/schemas/effect/session/rpi-action'
import { WORKFLOW_ACTIONS } from '@humanlayer/schemas/effect/session/workflow-progression'
import { describe, expect, it } from 'vitest'

import {
	handoffActionTitle,
	handoffNotes,
	isHandoffExcerpt,
	iterationHandoff,
	manualDraftAdvance,
	nextStepDraftPrompt,
} from './rpi-handoff'

describe('RPI handover drafts', () => {
	it('uses the invoked phase rather than the order of historical labels', () => {
		const labels = [{ name: 'rpi:design' }, { name: 'rpi:structure' }]
		expect(iterationHandoff(labels, 'rpi:structure')).toBe('/rpi:iterate-structure-outline')
		expect(iterationHandoff(labels, null)).toBeNull()
		expect(iterationHandoff([{ name: 'rpi:structure' }, { name: 'rpi:review' }], null)).toBe(
			'/rpi:iterate-structure-outline',
		)
		expect(iterationHandoff([{ name: 'rpi:structure' }, { name: 'constructor' }], null)).toBe(
			'/rpi:iterate-structure-outline',
		)
	})

	it('derives the title and label from the edited action and numbered implementation scope', () => {
		const revision = rpiLaunchAction('use the rpi:iterate-structure-outline skill\n\nClarify the checks')
		const implementation = rpiLaunchAction('/rpi:implement-outline Implement Phase 2 only')
		expect(revision && handoffActionTitle(revision)).toBe('Revise outline')
		expect(revision?.label.name).toBe('rpi:structure')
		expect(implementation && handoffActionTitle(implementation)).toBe('Implement Phase 2')
		expect(implementation?.label.name).toBe('rpi:implementation')
	})

	it('sets a review boundary for plan and outline handoffs', () => {
		expect(nextStepDraftPrompt('/rpi:implement-outline', '/rpi:implement-outline')).toBe(
			'Implement the next incomplete phase only. Run its checks, then stop for review.',
		)
		expect(nextStepDraftPrompt('/rpi:implement-plan', '/rpi:implement-plan Use the ticket')).toContain(
			'Implement the next incomplete phase only. Run its checks, then stop for review.',
		)
	})
	it('offers outline implementation after the worktree is ready, even without an agent suggestion', () => {
		expect(manualDraftAdvance('rpi:structure', 'outline_only', 'now')?.id).toBe('implement-outline')
		expect(manualDraftAdvance('rpi:structure', 'outline_only', 'later')?.id).toBe('setup-worktree')
		expect(iterationHandoff([], 'rpi:worktree-setup')).toBeNull()
		expect(manualDraftAdvance('rpi:worktree-setup', 'outline_only', 'later')?.id).toBe('implement-outline')
		expect(manualDraftAdvance('rpi:implementation', 'outline_only', 'now')?.id).toBe('describe-pr')
		expect(manualDraftAdvance('rpi:describe-pr', 'outline_only', 'now')).toBeNull()
	})

	it('keeps the chosen scope and attaches the latest source messages and artifact directory', () => {
		const notes = handoffNotes({
			prompt: 'Implement Phase 1 only.',
			taskSlug: 'onboarding',
			userMessage: 'I approve 04.',
			assistantUpdate: '04-outline.md is ready.',
		})
		expect(notes.startsWith('Implement Phase 1 only.')).toBe(true)
		expect(notes).toContain('.humanlayer/tasks/onboarding')
		expect(notes).toContain('I approve 04.')
		expect(notes).toContain('04-outline.md is ready.')
	})

	it('excludes injected user messages and preserves assistant updates about interruptions', () => {
		expect(isHandoffExcerpt('user', 'Base directory for this skill: /plugins/rpi')).toBe(false)
		expect(isHandoffExcerpt('user', 'use the rpi:create-system-design skill')).toBe(true)
		expect(isHandoffExcerpt('assistant', 'I fixed the request interrupted by user error.')).toBe(true)
	})
})

describe('hand-off titles', () => {
	it.each(WORKFLOW_ACTIONS)('titles %s instead of falling back to its label', (id) => {
		const action = { id, label: { name: `rpi:${id}`, title: 'label title' }, instructions: '' }
		expect(handoffActionTitle(action as Parameters<typeof handoffActionTitle>[0])).not.toBe('label title')
	})
})
