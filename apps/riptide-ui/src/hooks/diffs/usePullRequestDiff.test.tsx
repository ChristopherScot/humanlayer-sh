import { ORPCError } from '@orpc/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, expect, it, vi } from 'vitest'

import { usePullRequestDiff } from './usePullRequestDiff'

const { discover, files } = vi.hoisted(() => ({ discover: vi.fn(), files: vi.fn() }))
vi.mock('@/orpc/client', () => ({
	useRiptideApi: () => ({
		authScope: { userId: 'user', organizationId: 'org' },
		queryClient: {
			integrations: {
				github: {
					pullRequests: {
						listPullRequestBranches: {
							queryOptions: () => ({ queryKey: ['branches'], queryFn: discover }),
						},
					},
				},
			},
		},
		client: { integrations: { github: { pullRequests: { files } } } },
	}),
}))

function openTask() {
	const client = new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } })
	return renderHook(() => usePullRequestDiff('task'), {
		wrapper: ({ children }: { children: ReactNode }) => (
			<QueryClientProvider client={client}>{children}</QueryClientProvider>
		),
	}).result
}

afterEach(() => {
	cleanup()
	vi.resetAllMocks()
})

it('retries discovery without selecting the local stream until the task is known to have no linked PR', async () => {
	const failure = new TypeError('offline')
	discover.mockRejectedValue(failure)
	const result = openTask()
	await waitFor(() => expect(result.current?.error).toBe(failure))
	discover.mockResolvedValue({ branches: [], taskDiff: null })
	act(() => result.current?.retry?.())
	await waitFor(() => expect(result.current).toBeUndefined())
	expect(files).not.toHaveBeenCalled()
})

it('revalidates on desktop focus and keeps stale rows only through transient refresh failures', async () => {
	const taskDiff = { repoFullName: 'org/repo', number: 7, installed: true, url: 'https://github.com/org/repo/pull/7' }
	discover.mockResolvedValue({ branches: [], taskDiff })
	files.mockResolvedValueOnce({ repoId: '.', baseSha: 'base', headSha: 'head', files: [] })
	const result = openTask()
	await waitFor(() => expect(result.current?.status).toBe('ready'))
	const snapshot = result.current?.data
	files.mockRejectedValue(new ORPCError('SERVICE_UNAVAILABLE'))
	act(() => {
		window.dispatchEvent(new Event('focus'))
	})
	await waitFor(() => expect(result.current?.retry).toBeDefined())
	expect(result.current?.data).toBe(snapshot)
	expect(files.mock.calls[1]?.[0].knownRevision).toBe('base:head')
	files.mockRejectedValue(new ORPCError('FORBIDDEN'))
	act(() => result.current?.retry?.())
	await waitFor(() => expect(result.current?.status).toBe('unavailable'))
	expect(result.current?.data).toBeUndefined()
	const outage = new ORPCError('SERVICE_UNAVAILABLE')
	files.mockRejectedValue(outage)
	act(() => result.current?.retry?.())
	await waitFor(() => expect(result.current?.error).toBe(outage))
	expect(result.current?.data).toBeUndefined()
	expect(files.mock.calls.at(-1)?.[0].knownRevision).toBeUndefined()
	files.mockResolvedValue({ repoId: '.', baseSha: 'base', headSha: 'head', files: [] })
	act(() => result.current?.retry?.())
	await waitFor(() => expect(result.current?.status).toBe('ready'))
})
