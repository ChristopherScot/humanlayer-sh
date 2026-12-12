import { createHash } from 'node:crypto'

import {
	PullRequestFileSchema,
	type PullRequestFile,
} from '@humanlayer/riptide-api-contract/api/integrations/github/pull-requests/files'
import { Effect, Redacted } from 'effect'
import * as HttpClient from 'effect/http/HttpClient'
import * as HttpClientRequest from 'effect/http/HttpClientRequest'
import z from 'zod/v4'

import { GitHubIntegrationUnavailableError, GitHubRepositoryNotAccessibleError } from '../github.errors'

const revision = z.object({
	head: z.object({ sha: z.string() }),
	base: z.object({ sha: z.string() }),
	changed_files: z.number().int().nonnegative(),
})

/** GitHub supplies the compared paths, counts and hunks, including its rename detection. */
export const readPullRequestFiles = (input: {
	apiBaseUrl: URL
	installationToken: Redacted.Redacted<string>
	repoFullName: string
	number: number
	knownRevision?: string
}) =>
	Effect.gen(function* () {
		const http = yield* HttpClient.HttpClient
		const url = new URL(
			'/repos/' + input.repoFullName.split('/').map(encodeURIComponent).join('/') + '/pulls/' + input.number,
			input.apiBaseUrl,
		)
		const read = <T>(suffix: string, schema: z.ZodType<T>) =>
			Effect.gen(function* () {
				const response = yield* http.execute(
					HttpClientRequest.get(url.href + suffix).pipe(
						HttpClientRequest.bearerToken(Redacted.value(input.installationToken)),
						HttpClientRequest.setHeader('Accept', 'application/vnd.github+json'),
						HttpClientRequest.setHeader('X-GitHub-Api-Version', '2022-11-28'),
						HttpClientRequest.setHeader('User-Agent', 'HumanLayer-Riptide'),
					),
				)
				if ([401, 403, 404].includes(response.status))
					return yield* Effect.fail(
						new GitHubRepositoryNotAccessibleError({ repositoryId: input.repoFullName }),
					)
				if (response.status !== 200) return yield* Effect.fail(new Error('GitHub returned ' + response.status))
				const json = yield* response.json
				const parsed = schema.safeParse(json)
				if (!parsed.success) return yield* Effect.fail(new Error('Invalid GitHub PR file response'))
				return parsed.data
			})
		const before = yield* read('', revision)
		if (input.knownRevision === before.base.sha + ':' + before.head.sha)
			return { baseSha: before.base.sha, headSha: before.head.sha, files: null }
		if (before.changed_files > 3000) return yield* Effect.fail(new Error('PR exceeds the GitHub files API limit'))
		const files: PullRequestFile[] = []
		for (let page = 1; (page - 1) * 100 < before.changed_files; page++) {
			const pageFiles = yield* read('/files?per_page=100&page=' + page, PullRequestFileSchema.array())
			for (const file of pageFiles) {
				// File marks survive a restack when both the content and the reviewed hunks are identical.
				const patchId = createHash('sha256')
					.update(
						JSON.stringify([
							file.sha,
							file.status,
							file.filename,
							file.previous_filename,
							file.patch,
							file.additions,
							file.deletions,
						]),
					)
					.digest('hex')
				files.push({ ...file, patchId })
			}
		}
		const after = yield* read('', revision)
		if (
			before.base.sha !== after.base.sha ||
			before.head.sha !== after.head.sha ||
			files.length !== after.changed_files ||
			new Set(files.map((f) => f.filename)).size !== files.length
		)
			return yield* Effect.fail(new Error('Pull request changed during file retrieval'))
		return { baseSha: after.base.sha, headSha: after.head.sha, files }
	}).pipe(
		Effect.mapError((cause) =>
			cause instanceof GitHubRepositoryNotAccessibleError
				? cause
				: new GitHubIntegrationUnavailableError({ cause }),
		),
	)
