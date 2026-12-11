import { useQuery } from '@tanstack/react-query'

import { useRiptideApi } from '@/orpc/client'

type RiptideApi = ReturnType<typeof useRiptideApi>

/** The task's branches and their PRs. The panel and the PR inbox share one cache entry per task. */
export function pullRequestBranchesQuery({ queryClient, authScope }: RiptideApi, taskId: string) {
	const options = queryClient.integrations.github.pullRequests.listPullRequestBranches.queryOptions({
		input: { taskId },
		context: { silent: true },
	})
	return {
		...options,
		queryKey: [...options.queryKey, authScope],
		enabled: Boolean(authScope.userId && authScope.organizationId),
		retry: false,
		staleTime: 30_000,
	}
}

/**
 * The branch the task's PR lives on: the current branch with a PR first, then any branch with one.
 * `failed` means GitHub couldn't be asked, which is not the same as no PR; `retry` asks again.
 */
export function useTaskPullRequest(taskId: string) {
	const api = useRiptideApi()
	const { data, isPending, isError, isFetching, refetch } = useQuery({
		...pullRequestBranchesQuery(api, taskId),
		refetchOnWindowFocus: true,
		refetchInterval: 60_000,
	})
	const branches = data?.branches ?? []
	const installed = branches.filter((entry) => entry.installed)
	const withPr = installed.filter((entry) => entry.pullRequest)
	const branch =
		withPr.find((entry) => entry.isCurrent) ?? withPr[0] ?? installed.find((entry) => entry.isCurrent) ?? null
	const linkedBranch = branch?.pullRequest
		? branch
		: (branches.find((entry) => entry.pullRequest && entry.isCurrent) ??
			branches.find((entry) => entry.pullRequest))
	return {
		branch,
		linkedBranch,
		isLoading: isPending,
		failed: isError && !data,
		retrying: isFetching,
		retry: () => void refetch(),
	}
}
