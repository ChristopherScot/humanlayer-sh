import type { TaskDiffFilesResult } from '@/hooks/diffs/useTaskDiffFiles'

export function PullRequestDiffNotice({ files }: { files: TaskDiffFilesResult }) {
	if (!files.retryPullRequest) return null
	const message =
		files.status === 'ready'
			? 'Could not refresh the pull request. Showing the last loaded changes.'
			: files.pullRequestUrl
				? 'Could not load the pull request changes.'
				: 'Could not check whether this task has a pull request.'
	return (
		<div role="alert" className="p-3 text-sm">
			{message}{' '}
			<button type="button" className="underline" onClick={files.retryPullRequest}>
				Try again
			</button>
			{files.pullRequestUrl ? (
				<a className="ml-3 underline" href={files.pullRequestUrl + '/files'} target="_blank" rel="noreferrer">
					View on GitHub
				</a>
			) : null}
		</div>
	)
}
