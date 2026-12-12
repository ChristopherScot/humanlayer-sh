import type { Session } from '@humanlayer/db/tables/sessions'
import { rpiLaunchAction } from '@humanlayer/schemas/effect/session/rpi-action'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { NextStepCard } from './NextStepCard'

const { navigate } = vi.hoisted(() => ({ navigate: vi.fn() }))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate }))
vi.mock('@/orpc/client', () => ({ useRiptideApi: () => ({ client: {} }) }))
vi.mock('@/minimalist/lib/use-action', () => ({ useAction: () => ({ pending: false, run: vi.fn() }) }))
vi.mock('@/hooks/live-queries/useExistingSessionForNextStep', () => ({
	useExistingSessionForNextStep: () => ({ siblingSessionId: null }),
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

const task = { id: 'task', workspace_id: null }
const host = { online: true } as Parameters<typeof NextStepCard>[0]['host']

beforeEach(() => {
	localStorage.clear()
	navigate.mockClear()
})
afterEach(cleanup)

describe('NextStepCard', () => {
	it('opens the shared draft with the chosen action and the source session settings', () => {
		render(<NextStepCard session={session('a')} task={task} host={host} />)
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
			<NextStepCard
				session={{ ...session('a'), next_step_suggestions: [] }}
				task={task}
				host={host}
				manualAction={rpiLaunchAction('/rpi:implement-outline')}
			/>,
		)
		expect(screen.getByRole('group', { name: 'Next step' })).toHaveTextContent('Implement outline')
		fireEvent.click(screen.getByRole('button', { name: /Open draft/ }))
		expect(navigate).toHaveBeenCalledWith({
			to: '/sessions/draft',
			search: expect.objectContaining({
				slashCommand: '/rpi:implement-outline',
				prompt: 'Implement the next incomplete phase only. Run its checks, then stop for review.',
			}),
		})
	})

	it('folds into a thin row for that session and opens again from it', () => {
		const { rerender } = render(<NextStepCard session={session('a')} task={task} host={host} />)
		expect(screen.getByRole('group', { name: 'Next step' })).toHaveTextContent('Write the plan')
		fireEvent.click(screen.getByRole('button', { name: 'Hide next step' }))
		expect(screen.queryByRole('group', { name: 'Next step' })).toBeNull()
		const row = screen.getByRole('button', { name: 'Show next step: Write the plan' })

		// Another session still shows its card; coming back keeps this one folded.
		rerender(<NextStepCard session={session('b')} task={task} host={host} />)
		expect(screen.getByRole('group', { name: 'Next step' })).toBeInTheDocument()
		rerender(<NextStepCard session={session('a')} task={task} host={host} />)
		fireEvent.click(screen.getByRole('button', { name: 'Show next step: Write the plan' }))
		expect(screen.getByRole('group', { name: 'Next step' })).toBeInTheDocument()
		expect(row.isConnected).toBe(false)
	})
})
