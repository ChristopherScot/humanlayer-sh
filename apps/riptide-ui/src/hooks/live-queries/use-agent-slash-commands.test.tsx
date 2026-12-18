import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

import { useAgentSlashCommands } from './use-agent-slash-commands'

const discover = vi.hoisted(() => vi.fn(async (_input: unknown) => null))
vi.mock('@/components/providers/SyncProvider', () => ({ useSync: () => ({}) }))
vi.mock('@tanstack/react-db', () => ({ useLiveQuery: () => ({ isReady: true, data: [] }) }))
vi.mock('@/orpc/client', () => ({
	useRiptideApi: () => ({
		queryClient: {
			agentCommands: {
				discoverWorkspace: {
					queryOptions: ({ input }: { input: unknown }) => ({
						queryKey: ['discover', input],
						queryFn: () => discover(input),
					}),
				},
			},
		},
	}),
}))

afterEach(() => {
	vi.useRealTimers()
})

it('never requests command discovery on the new host with a previous host’s directory', async () => {
	vi.useFakeTimers()
	const client = new QueryClient()
	const mac = { hostId: 'mac', workspacePath: '/Users/me/web' }
	const vm = { hostId: 'vm', workspacePath: '/srv/api' }
	const { rerender } = renderHook(
		(location: { hostId: string; workspacePath: string | null }) =>
			useAgentSlashCommands({ ...location, agent: 'claude', fallbackCommands: [] }),
		{
			initialProps: mac,
			wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
		},
	)
	rerender({ hostId: 'vm', workspacePath: null })
	rerender(vm)
	await act(async () => vi.advanceTimersByTimeAsync(500))
	expect(discover.mock.calls).toEqual([[{ ...mac, agent: 'claude' }], [{ ...vm, agent: 'claude' }]])
})
