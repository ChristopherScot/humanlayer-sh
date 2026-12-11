import type { CheckGroups } from '@/components/github/check-groups'
export { pullRequestBranchesQuery, useTaskPullRequest } from '@/hooks/useTaskPullRequest'

export type PullRequestBadge = { label: string; tone: 'add' | 'del' | 'muted' }

/**
 * The one thing worth knowing about a PR at a glance, most urgent first:
 * closed or merged, then failing checks, running checks, requested changes, draft, approval, passing checks.
 */
export function pullRequestBadge(
	pr: { state: string; isDraft: boolean; reviewDecision?: string | null },
	checks: Pick<CheckGroups, 'failed' | 'running' | 'passed'>,
): PullRequestBadge {
	if (pr.state === 'merged') return { label: 'Merged', tone: 'muted' }
	if (pr.state === 'closed') return { label: 'Closed', tone: 'muted' }
	if (checks.failed.length > 0) return { label: `${checks.failed.length} failing`, tone: 'del' }
	if (checks.running.length > 0) return { label: `${checks.running.length} running`, tone: 'muted' }
	if (pr.reviewDecision === 'CHANGES_REQUESTED') return { label: 'Changes requested', tone: 'del' }
	if (pr.isDraft) return { label: 'Draft', tone: 'muted' }
	if (pr.reviewDecision === 'APPROVED') return { label: 'Approved', tone: 'add' }
	if (checks.passed.length > 0) return { label: 'Checks pass', tone: 'add' }
	return { label: 'Open', tone: 'muted' }
}
