import {
	buildCodeViewItems,
	createCodeViewItemVersionState,
} from '@humanlayer/ui/lib/diff-review/build-code-view-items'
import { describe, it, expect } from 'vitest'

import { projectPullRequestDiff } from './project-pull-request-diff'

describe('published pull request changes', () => {
	it('updates both totals and rendered hunks after a remote rewrite without a worktree capture', () => {
		const state = createCodeViewItemVersionState()
		const file = { filename: 'notes.txt', status: 'modified', sha: '123', additions: 1, deletions: 1 }
		const snapshot = (patchId: string, patch: string, additions: number) => {
			const result = projectPullRequestDiff('task', 'org/project', 12, {
				repoId: '.',
				files: [{ ...file, patchId, patch, additions }],
			})
			const items = buildCodeViewItems(result.rows, [...result.comparisons.values()], new Set(), {}, state)
			return { result, item: items[0] }
		}
		const first = snapshot('before', '@@ -1 +1 @@\n-old\n+new', 1)
		const next = snapshot('after', '@@ -1 +1,2 @@\n-old\n+new\n+stacked', 2)
		expect(next.result.rows.map((row) => [row.id, row.additions, row.deletions])).toEqual([
			['task:.:notes.txt', 2, 1],
		])
		expect(next.result.omittedFileIds.size).toBe(0)
		expect(next.item?.version).not.toBe(first.item?.version)
		expect([...next.result.comparisons.values()][0]?.patch?.additionLines.join('')).toContain('stacked')
	})

	it('retains GitHub counts for a file whose text diff was omitted', () => {
		const diff = projectPullRequestDiff('task', 'org/project', 12, {
			repoId: '.',
			files: [
				{ filename: 'large', sha: '123', patchId: 'large', status: 'added', additions: 1999, deletions: 0 },
			],
		})
		expect(diff.rows[0]?.additions).toBe(1999)
		expect([...diff.omittedFileIds]).toEqual(['task:.:large'])
	})
})
