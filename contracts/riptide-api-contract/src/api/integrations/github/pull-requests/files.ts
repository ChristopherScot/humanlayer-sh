import z from 'zod/v4'

import { contractBuilder } from '../../../../contract-builder'

export const PullRequestFileSchema = z.object({
	sha: z.string(),
	filename: z.string(),
	previous_filename: z.string().optional(),
	status: z.string(),
	additions: z.number().int().nonnegative(),
	deletions: z.number().int().nonnegative(),
	patch: z.string().optional(),
})
export const ReviewFileSchema = PullRequestFileSchema.extend({ patchId: z.string() })
export type PullRequestFile = z.infer<typeof ReviewFileSchema>

export const pullRequestFilesContract = contractBuilder
	.input(
		z.object({
			taskId: z.uuid(),
			repoFullName: z.string(),
			number: z.number().int().positive(),
			knownRevision: z.string().optional(),
		}),
	)
	.output(
		z.object({
			repoId: z.string(),
			files: z.array(ReviewFileSchema).nullable(),
			baseSha: z.string(),
			headSha: z.string(),
		}),
	)
