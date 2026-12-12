import type { PullRequestFile } from '@humanlayer/riptide-api-contract/api/integrations/github/pull-requests/files'
import { ORPCError } from '@orpc/client'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo } from 'react'

import { pullRequestBranchesQuery } from '@/hooks/useTaskPullRequest'
import { useRiptideApi } from '@/orpc/client'

import { projectPullRequestDiff } from './project-pull-request-diff'

function canUseSnapshot(error: Error | null) {
	if (!error) return true
	if (error instanceof ORPCError) return error.status >= 500 || error.status === 429
	return error instanceof TypeError
}

export function usePullRequestDiff(taskId: string) {
	const api = useRiptideApi()
	const { client, authScope } = api
	const cache = useQueryClient()
	const branches = useQuery({
		...pullRequestBranchesQuery(api, taskId),
		refetchInterval: 60_000,
		refetchOnWindowFocus: 'always',
	})
	const target = branches.data?.taskDiff
	const number = target?.number
	const repo = target?.repoFullName ?? ''
	const enabled = target?.installed === true && canUseSnapshot(branches.error)
	const queryKey = ['pullRequestFiles', authScope, taskId, repo, number] as const
	const query = useQuery({
		queryKey,
		queryFn: async ({ signal }) => {
			if (!number) throw new Error('Missing pull request')
			const previous = cache.getQueryData<{
				repoId: string
				baseSha: string
				headSha: string
				files: PullRequestFile[]
			}>(queryKey)
			const result = await client.integrations.github.pullRequests.files(
				{
					taskId,
					repoFullName: repo,
					number,
					knownRevision: previous ? previous.baseSha + ':' + previous.headSha : undefined,
				},
				{ signal, context: { silent: true } },
			)
			if (result.files) return { ...result, files: result.files }
			if (previous) return previous.repoId === result.repoId ? previous : { ...previous, repoId: result.repoId }
			throw new Error('Missing pull request snapshot')
		},
		enabled,
		staleTime: 15_000,
		refetchInterval: 60_000,
		refetchOnWindowFocus: 'always',
		retry: (attempt, error) => attempt < 1 && canUseSnapshot(error),
	})
	const refreshBranches = branches.refetch
	const refreshFiles = query.refetch
	const refresh = useCallback(() => {
		void refreshBranches({ cancelRefetch: false })
		if (enabled) void refreshFiles({ cancelRefetch: false })
	}, [enabled, refreshBranches, refreshFiles])
	// TanStack listens for visibility changes. A desktop window can stay visible while unfocused.
	useEffect(() => {
		if (!branches.isEnabled) return
		window.addEventListener('focus', refresh)
		return () => window.removeEventListener('focus', refresh)
	}, [branches.isEnabled, refresh])

	const snapshot = enabled && canUseSnapshot(query.error) ? query.data : undefined
	const data = useMemo(
		() => (snapshot && number ? projectPullRequestDiff(taskId, repo, number, snapshot) : undefined),
		[taskId, repo, number, snapshot],
	)
	if (!target && branches.data && canUseSnapshot(branches.error)) return undefined
	const error = branches.error ?? query.error
	const unavailable = Boolean(error) || target?.installed === false
	const status: 'ready' | 'unavailable' | 'loading' = data ? 'ready' : unavailable ? 'unavailable' : 'loading'
	return {
		data,
		status,
		error: data ? null : error,
		retry: unavailable ? refresh : undefined,
		url: target?.url,
	} as const
}
export type PullRequestDiff = NonNullable<ReturnType<typeof usePullRequestDiff>>
