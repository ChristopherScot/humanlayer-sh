import { organizationSettings } from '@humanlayer/db/tables/organization-settings'
import { pullRequestSessions } from '@humanlayer/db/tables/pull-request-sessions'
import type { PullRequestBranch } from '@humanlayer/riptide-api-contract/api/integrations/github/pull-requests/list-branches'
import { and, eq } from 'drizzle-orm'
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

export const listPullRequestBranches = (input: {
	readonly organizationId: string
	readonly userId: string
	readonly scope: PullRequestScope
}) =>
	Effect.gen(function* () {
		const repositories = yield* loadScopeRepositories(input)
		const candidates = collectPullRequestCandidates(repositories)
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
		if (!('taskId' in input.scope) || records.length === 0) return { branches, taskDiff: null }

		// A branch can be reused across tasks. Use the links recorded for each PR number,
		// including sessions credited alongside a different primary task.
		const taskId = input.scope.taskId
		const db = yield* PostgresDb
		const links = yield* db.query(
			db.client
				.select({ repo: pullRequestSessions.repo_full_name, number: pullRequestSessions.number })
				.from(organizationSettings)
				.leftJoin(
					pullRequestSessions,
					and(
						eq(pullRequestSessions.organization_id, organizationSettings.organization_id),
						eq(pullRequestSessions.task_id, taskId),
					),
				)
				.where(
					and(
						eq(organizationSettings.organization_id, input.organizationId),
						eq(organizationSettings.github_integration_enabled, true),
					),
				),
		)
		// Even a primary task link requires the organization to have GitHub enabled.
		if (!links.length) return { branches, taskDiff: null }
		const linked = records.filter(
			(record) =>
				record.task_id === taskId ||
				links.some((link) => link.repo === record.repo_full_name && link.number === record.number),
		)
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
