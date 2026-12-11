import type { PullRequestFile } from '@humanlayer/riptide-api-contract/api/integrations/github/pull-requests/files'
import { parseTaskDiffFileRow } from '@humanlayer/streams/diff'
import { getDiffLineCounts, type DiffReviewComparison } from '@humanlayer/ui/lib/diff-review/build-code-view-items'
import { processFile } from '@pierre/diffs'

const fileStatus = {
	added: { changeType: 'added', patchType: 'new' },
	removed: { changeType: 'deleted', patchType: 'deleted' },
	renamed: { changeType: 'renamed', patchType: 'rename-changed' },
	modified: { changeType: 'modified', patchType: 'change' },
} as const

export function projectPullRequestDiff(
	taskId: string,
	repository: string,
	number: number,
	data: { repoId: string; files: PullRequestFile[] },
) {
	const { repoId } = data
	const comparisons = new Map<string, DiffReviewComparison>()
	const omittedFileIds = new Set<string>()
	const rows = data.files.map((file) => {
		const path = file.filename
		const prevPath = file.previous_filename
		const id = `${taskId}:${repoId}:${path}`
		const versionId = `github/${repository}/pull/${number}:${file.patchId}`
		const status = Object.hasOwn(fileStatus, file.status)
			? fileStatus[file.status as keyof typeof fileStatus]
			: fileStatus.modified
		const { changeType } = status
		// Fixed headers let the parser accept paths containing tabs, newlines, or Git quoting.
		// The GitHub file record carries the authoritative names and change type.
		const patch = processFile('diff --git a/file b/file\n--- a/file\n+++ b/file\n' + (file.patch ?? '') + '\n', {
			cacheKey: versionId,
		})
		if (patch && (file.patch || (changeType === 'renamed' && file.additions === 0 && file.deletions === 0))) {
			patch.name = path
			patch.prevName = prevPath
			patch.type = changeType === 'renamed' && !file.patch ? 'rename-pure' : status.patchType
			const counts = getDiffLineCounts(patch)
			if (counts.additions === file.additions && counts.deletions === file.deletions) {
				comparisons.set(versionId, { fileId: id, oldFile: null, newFile: null, patch })
			} else omittedFileIds.add(id)
		} else omittedFileIds.add(id)
		return parseTaskDiffFileRow({
			taskId,
			repoId,
			repoDisplayName: '.',
			sessionId: '',
			id,
			path,
			prevPath,
			changeType,
			additions: file.additions,
			deletions: file.deletions,
			binary: false,
			generated: false,
			versionId,
			updatedAt: '',
		})
	})
	return { rows, comparisons, omittedFileIds }
}
