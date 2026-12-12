import { pullRequestDiffMessage, type TaskDiffFilesResult } from '@/hooks/diffs/useTaskDiffFiles'

export function PullRequestDiffNotice({ files }: { files: TaskDiffFilesResult }) {
	if (!files.retryPullRequest) return null
	return (
		<div role="alert" className="p-3 text-sm">
			{pullRequestDiffMessage(files)}{' '}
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
