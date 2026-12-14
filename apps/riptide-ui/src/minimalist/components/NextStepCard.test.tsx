import type { Session } from '@humanlayer/db/tables/sessions'
import { singlePhaseImplementationInstructions } from '@humanlayer/schemas/effect/session/rpi-action'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { rpiActionTitle } from '@/utils/rpi-handoff'

import { NextStepCard } from './NextStepCard'

const { navigate } = vi.hoisted(() => ({ navigate: vi.fn() }))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate }))
vi.mock('@/orpc/client', () => ({ useRiptideApi: () => ({ client: {} }) }))
vi.mock('@/minimalist/lib/use-action', () => ({ useAction: () => ({ pending: false, run: vi.fn() }) }))
vi.mock('@/hooks/live-queries/useExistingSessionForNextStep', () => ({
	useExistingSessionForNextStep: () => ({ siblingSessionId: null, isReady: true }),
}))

const session = (id: string) =>
	({
		id,
		task_id: 'task',
		host_id: 'host',
		working_directory: '/repo',
		created_at: new Date(0),
		next_step_suggestions: [
			{
				parsedAt: 0,
				extraction: {
					type: 'next_step_found',
					nextStepPrompt: 'use the rpi:create-plan skill for the task',
					nextStepSummary: 'Proceed to the plan',
					nextStepType: 'create-plan',
					taskReference: 'task',
				},
			},
		],
	}) as unknown as Session

const task = { id: 'task', workspace_id: null, workflow_type: 'outline_only', worktree_timing: 'now' } as const
const host = { online: true } as Parameters<typeof NextStepCard>[0]['host']
const card = (target: Session) => (
	<NextStepCard session={target} task={task} host={host} invokedLabel={null} hasPendingApprovals={false} />
)

beforeEach(() => {
	localStorage.clear()
	navigate.mockClear()
})
afterEach(cleanup)

describe('NextStepCard', () => {
	it('opens the shared draft with the chosen action and the source session settings', () => {
		render(card(session('a')))
		fireEvent.click(screen.getByRole('button', { name: /Continue/ }))
		expect(navigate).toHaveBeenCalledWith({
			to: '/sessions/draft',
			search: expect.objectContaining({
				sourceSessionId: 'a',
				taskId: 'task',
				hostId: 'host',
				workingDirectory: '/repo',
				slashCommand: '/rpi:create-plan',
				prompt: 'for the task',
				workflowHandoff: true,
			}),
		})
	})

	it('opens a single-phase implementation draft after an outline is approved without a new suggestion', () => {
		render(
			card({
				...session('a'),
				status: 'ready_for_input',
				labels: [{ name: 'rpi:structure', title: 'structure' }],
				next_step_suggestions: [],
			} as Session),
		)
		expect(screen.getByRole('group', { name: 'Next step' })).toHaveTextContent('Implement outline')
		fireEvent.click(screen.getByRole('button', { name: /Open draft/ }))
		expect(navigate).toHaveBeenCalledWith({
			to: '/sessions/draft',
			search: expect.objectContaining({
				slashCommand: '/rpi:implement-outline',
				prompt: singlePhaseImplementationInstructions(undefined),
			}),
		})
	})

	it('folds into a thin row and opens again from it', () => {
		const { rerender } = render(card(session('a')))
		expect(screen.getByRole('group', { name: 'Next step' })).toHaveTextContent(`${rpiActionTitle('create-plan')}`)
		fireEvent.click(screen.getByRole('button', { name: 'Hide next step' }))
		expect(screen.queryByRole('group', { name: 'Next step' })).toBeNull()
		const row = screen.getByRole('button', { name: `Show next step: ${rpiActionTitle('create-plan')}` })

		fireEvent.click(screen.getByRole('button', { name: `Show next step: ${rpiActionTitle('create-plan')}` }))
		expect(screen.getByRole('group', { name: 'Next step' })).toBeInTheDocument()
		expect(row.isConnected).toBe(false)
	})

	it('shows the card again on the next visit and stores nothing', () => {
		const first = render(card(session('a')))
		fireEvent.click(screen.getByRole('button', { name: 'Hide next step' }))
		first.unmount()

		render(card(session('a')))
		expect(screen.getByRole('group', { name: 'Next step' })).toBeInTheDocument()
		expect(localStorage.length).toBe(0)
	})
})
