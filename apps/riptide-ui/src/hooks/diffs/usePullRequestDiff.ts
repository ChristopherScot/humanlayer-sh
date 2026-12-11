import type { PullRequestFile } from '@humanlayer/riptide-api-contract/api/integrations/github/pull-requests/files'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'

import { useTaskPullRequest } from '@/hooks/useTaskPullRequest'
import { useRiptideApi } from '@/orpc/client'

import { projectPullRequestDiff } from './project-pull-request-diff'

export function usePullRequestDiff(taskId: string) {
	const { linkedBranch: branch, isLoading, failed } = useTaskPullRequest(taskId)
	const { client, authScope } = useRiptideApi()
	const cache = useQueryClient()
	const number = branch?.pullRequest?.number
	const repo = branch?.repoFullName ?? ''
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
		enabled: number !== undefined && branch?.installed === true,
		staleTime: 15_000,
		refetchInterval: 60_000,
		refetchOnWindowFocus: 'always',
		retry: 1,
	})
	const data = useMemo(
		() => (query.data && number ? projectPullRequestDiff(taskId, repo, number, query.data) : undefined),
		[taskId, repo, number, query.data],
	)
	if (!number && !isLoading && !failed) return undefined
	return {
		data: failed || query.isError || !branch?.installed ? undefined : data,
		status:
			failed || (number !== undefined && !branch?.installed) || query.isError
				? ('unavailable' as const)
				: data
					? ('ready' as const)
					: ('loading' as const),
		error: query.error ?? null,
		url: branch?.pullRequest?.url,
	}
}
export type PullRequestDiff = NonNullable<ReturnType<typeof usePullRequestDiff>>
