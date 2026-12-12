import type { PullRequestFile } from '@humanlayer/riptide-api-contract/api/integrations/github/pull-requests/files'
import { ORPCError } from '@orpc/client'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo } from 'react'

import { pullRequestBranchesQuery } from '@/hooks/useTaskPullRequest'
import { useRiptideApi } from '@/orpc/client'

import { projectPullRequestDiff } from './project-pull-request-diff'

type ReviewSource =
	| { kind: 'local' }
	| { kind: 'unavailable'; url?: string; error: Error | null }
	| {
			kind: 'published'
			url: string
			repo: string
			number: number
			repoId: string
			baseSha: string
			headSha: string
			files: PullRequestFile[]
	  }

function transient(error: unknown) {
	if (error instanceof ORPCError) return error.status >= 500 || error.status === 429
	return error instanceof TypeError
}

export function usePullRequestDiff(taskId: string) {
	const api = useRiptideApi()
	const cache = useQueryClient()
	const branches = pullRequestBranchesQuery(api, taskId)
	const queryKey = ['taskReviewSource', api.authScope, taskId] as const
	const query = useQuery({
		queryKey,
		queryFn: async ({ signal }): Promise<ReviewSource> => {
			const prior = cache.getQueryData<ReviewSource>(queryKey)
			let url: string | undefined
			try {
				const { taskDiff } = await cache.fetchQuery({ ...branches, staleTime: 0 })
				if (!taskDiff) return { kind: 'local' }
				url = taskDiff.url
				if (!taskDiff.installed) return { kind: 'unavailable', url, error: null }
				const { repoFullName: repo, number } = taskDiff
				const previous =
					prior?.kind === 'published' && prior.repo === repo && prior.number === number ? prior : undefined
				const result = await api.client.integrations.github.pullRequests.files(
					{
						taskId,
						repoFullName: repo,
						number,
						knownRevision: previous ? previous.baseSha + ':' + previous.headSha : undefined,
					},
					{ signal, context: { silent: true } },
				)
				const files = result.files ?? previous?.files
				if (!files) throw new Error('Missing pull request snapshot')
				return { kind: 'published', repo, number, url, ...result, files }
			} catch (cause) {
				// Only a transient failure for the same target may keep the previous snapshot.
				// Returning an unavailable result replaces cached source on access loss.
				if (transient(cause) && (!url || (prior?.kind === 'published' && prior.url === url))) throw cause
				return {
					kind: 'unavailable',
					url,
					error: cause instanceof Error ? cause : new Error('Pull request unavailable'),
				}
			}
		},
		enabled: branches.enabled,
		staleTime: 15_000,
		refetchInterval: 60_000,
		refetchOnWindowFocus: 'always',
		retry: 1,
	})
	const refetch = query.refetch
	const refresh = useCallback(() => {
		void refetch({ cancelRefetch: false })
	}, [refetch])
	// TanStack listens for visibility changes. A desktop window can stay visible while unfocused.
	useEffect(() => {
		if (!branches.enabled) return
		window.addEventListener('focus', refresh)
		return () => window.removeEventListener('focus', refresh)
	}, [branches.enabled, refresh])

	const source = query.data
	const data = useMemo(
		() =>
			source?.kind === 'published'
				? projectPullRequestDiff(taskId, source.repo, source.number, source)
				: undefined,
		[taskId, source],
	)
	if (source?.kind === 'local') return undefined
	const error = source?.kind === 'unavailable' ? source.error : query.error
	const status: 'ready' | 'unavailable' | 'loading' = data ? 'ready' : query.isPending ? 'loading' : 'unavailable'
	return {
		data,
		status,
		error: data ? null : error,
		retry: status === 'unavailable' || query.isError ? refresh : undefined,
		url: source?.url,
	}
}
export type PullRequestDiff = NonNullable<ReturnType<typeof usePullRequestDiff>>
