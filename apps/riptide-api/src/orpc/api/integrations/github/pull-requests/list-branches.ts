import { organizationSettings } from '@humanlayer/db/tables/organization-settings'
import { pullRequestSessions } from '@humanlayer/db/tables/pull-request-sessions'
import { pullRequests, type PullRequest } from '@humanlayer/db/tables/pull-requests'
import type { PullRequestBranch } from '@humanlayer/riptide-api-contract/api/integrations/github/pull-requests/list-branches'
import { and, desc, eq } from 'drizzle-orm'
import { Effect } from 'effect'

import { findActiveInstallationRepositories } from '../../../../../effects/services/github/github.persistence'
import {
	findPullRequestsForBranches,
	selectEarlierPullRequestsForBranch,
	selectPullRequestForBranch,
	toPanelPullRequest,
} from '../../../../../effects/services/github/pull-requests/persistence'
import { PostgresDb } from '../../../../../effects/services/postgres/postgres-db.service'
import { collectPullRequestCandidates, loadScopeRepositories, type PullRequestScope } from './resolve-target'

/** Without an installation GitHub cannot say which branch is the default, so the usual names stand in. */
const isConventionalDefaultBranch = (branch: string): boolean => branch === 'main' || branch === 'master'

// A task can commit to a PR in a separate worktree without observing its branch.
// A past checkout alone is not sufficient evidence to replace a task's local review.
const taskReviewRecords = (organizationId: string, taskId: string, primary: readonly PullRequest[]) =>
	Effect.gen(function* () {
		const db = yield* PostgresDb
		const rows = yield* db.query(
			db.client
				.select({ record: pullRequests })
				.from(organizationSettings)
				.leftJoin(
					pullRequestSessions,
					and(
						eq(pullRequestSessions.organization_id, organizationSettings.organization_id),
						eq(pullRequestSessions.task_id, taskId),
						eq(pullRequestSessions.tier, 'committed'),
					),
				)
				.leftJoin(
					pullRequests,
					and(
						eq(pullRequests.organization_id, pullRequestSessions.organization_id),
						eq(pullRequests.repo_full_name, pullRequestSessions.repo_full_name),
						eq(pullRequests.number, pullRequestSessions.number),
					),
				)
				.where(
					and(
						eq(organizationSettings.organization_id, organizationId),
						eq(organizationSettings.github_integration_enabled, true),
					),
				)
				.orderBy(desc(pullRequests.updated_at)),
		)
		// The left joins retain the settings row even for tasks with only primary links.
		if (!rows.length) return []
		return [...primary, ...rows.flatMap(({ record }) => (record && record.task_id !== taskId ? [record] : []))]
	})

export const listPullRequestBranches = (input: {
	readonly organizationId: string
	readonly userId: string
	readonly scope: PullRequestScope
}) =>
	Effect.gen(function* () {
		const repositories = yield* loadScopeRepositories(input)
		const linked =
			'taskId' in input.scope
				? yield* taskReviewRecords(input.organizationId, input.scope.taskId, repositories.records)
				: []
		const candidates = collectPullRequestCandidates({
			...repositories,
			records: linked.length ? linked : repositories.records,
		})
		const installedRepositories = yield* findActiveInstallationRepositories({
			organizationId: input.organizationId,
			repoFullNames: candidates.map((candidate) => candidate.repoFullName),
		})
		const listed = candidates.flatMap((candidate) => {
			const repository = installedRepositories.get(candidate.repoFullName.toLowerCase()) ?? null
			const defaultBranch = repository?.defaultBranch ?? null
			const isDefaultBranch =
				defaultBranch === null
					? isConventionalDefaultBranch(candidate.branch)
					: defaultBranch === candidate.branch
			if (isDefaultBranch) return []
			return [{ candidate, repository }]
		})
		// The branch is the key: a record another session or task opened still describes this branch.
		const records = yield* findPullRequestsForBranches({
			organizationId: input.organizationId,
			keys: listed.map(({ candidate }) => ({
				repoFullName: candidate.repoFullName,
				branch: candidate.branch,
			})),
		})

		const branches = listed.map(({ candidate, repository }) => {
			const record = selectPullRequestForBranch(records, candidate)
			return {
				repoFullName: repository?.fullName ?? candidate.repoFullName,
				branch: candidate.branch,
				isCurrent: candidate.isCurrent,
				installed: repository !== null,
				sessionIds: [...candidate.sessionIds],
				pullRequest: record ? toPanelPullRequest(record) : null,
				earlierPullRequests: selectEarlierPullRequestsForBranch(records, candidate, record).map(
					toPanelPullRequest,
				),
			} satisfies PullRequestBranch
		})
		for (const { candidate, repository } of listed) {
			const record = selectPullRequestForBranch(linked, candidate)
			if (record)
				return {
					branches,
					taskDiff: {
						repoFullName: record.repo_full_name,
						number: record.number,
						url: record.url,
						installed: repository !== null,
					},
				}
		}
		return { branches, taskDiff: null }
	}).pipe(
		Effect.withSpan('github.pull_requests.list_branches', {
			attributes: { organization_id: input.organizationId },
		}),
	)
