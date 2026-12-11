import { tasks } from '@humanlayer/db/tables/tasks'
import { workspaces } from '@humanlayer/db/tables/workspaces'
import { normalizeRepositoryIdentity, repositoryNameFromIdentity } from '@humanlayer/schemas/effect/project-workspace'
import { and, eq } from 'drizzle-orm'
import { Effect } from 'effect'

import { GitHubService } from '../../../../../effects/services/github/github.service'
import { PostgresDb } from '../../../../../effects/services/postgres/postgres-db.service'
import { effectOrpcBaseOrganizationRequired } from '../../../../effect-base'
import { captureQueryFailure } from './capture-query-failure'
import { listPullRequestBranches } from './list-branches'

export const pullRequestFilesProcedure =
	effectOrpcBaseOrganizationRequired.integrations.github.pullRequests.files.effect(function* ({
		input,
		context,
		errors,
	}) {
		const organizationId = context.auth.organizationId

		const branches = yield* listPullRequestBranches({
			organizationId,
			userId: context.auth.userId,
			scope: input,
		}).pipe(
			Effect.catchTags({
				PullRequestTargetUnresolvedError: (error) =>
					Effect.fail(errors.NOT_FOUND({ data: { message: error.reason } })),
				PostgresDbQueryError: (cause) =>
					captureQueryFailure(
						'list_pull_request_branches',
						organizationId,
					)(cause).pipe(Effect.andThen(Effect.fail(errors.SERVICE_UNAVAILABLE()))),
				GitHubIntegrationUnavailableError: () => Effect.fail(errors.SERVICE_UNAVAILABLE()),
			}),
		)

		const branch = branches.find(
			(b) =>
				b.installed &&
				b.repoFullName.toLowerCase() === input.repoFullName.toLowerCase() &&
				b.pullRequest?.number === input.number,
		)
		if (!branch) return yield* Effect.fail(errors.NOT_FOUND())
		// Review comments, editor links and copied paths use the workspace's logical repository path.
		const db = yield* PostgresDb
		const [workspace] = yield* db
			.query(
				db.client
					.select({ repositories: workspaces.repositories, legacy: tasks.workspace_state })
					.from(tasks)
					.leftJoin(
						workspaces,
						and(eq(workspaces.id, tasks.workspace_id), eq(workspaces.organization_id, organizationId)),
					)
					.where(and(eq(tasks.id, input.taskId), eq(tasks.organization_id, organizationId))),
			)
			.pipe(Effect.catchTag('PostgresDbQueryError', () => Effect.fail(errors.SERVICE_UNAVAILABLE())))
		const identity = 'github.com/' + branch.repoFullName.toLowerCase()
		const projectRepo = workspace?.repositories?.find((repo) => repo.repositoryIdentity.toLowerCase() === identity)
		const legacy = workspace?.legacy?.repos
		const legacyRepo = legacy?.find(
			(repo) => repo.remoteUrl && normalizeRepositoryIdentity(repo.remoteUrl)?.toLowerCase() === identity,
		)
		const repoId =
			projectRepo && workspace?.repositories
				? workspace.repositories.length === 1
					? '.'
					: repositoryNameFromIdentity(projectRepo.repositoryIdentity)
				: (legacyRepo?.path ?? (legacy?.length === 1 ? legacy[0]?.path : undefined) ?? '.')
		const github = yield* GitHubService
		const diff = yield* github
			.pullRequestFiles({
				organizationId,
				repoFullName: branch.repoFullName,
				number: input.number,
				knownRevision: input.knownRevision,
			})
			.pipe(
				Effect.catchTags({
					GitHubConnectionNotFoundError: () => Effect.fail(errors.NOT_FOUND()),
					GitHubRepositoryNotAccessibleError: () => Effect.fail(errors.NOT_FOUND()),
					GitHubMissingPermissionsError: () => Effect.fail(errors.FORBIDDEN()),
					GitHubIntegrationUnavailableError: () => Effect.fail(errors.SERVICE_UNAVAILABLE()),
					GitHubIntegrationNotConfiguredError: () => Effect.fail(errors.SERVICE_UNAVAILABLE()),
				}),
			)
		return { ...diff, repoId }
	})
