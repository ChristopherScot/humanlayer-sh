import { artifactOperationsLog } from '@humanlayer/db/tables/artifact-operations-log'
import { artifacts } from '@humanlayer/db/tables/artifacts'
import { conversationEvents } from '@humanlayer/db/tables/conversation-events'
import { sessions } from '@humanlayer/db/tables/sessions'
import { taskUserSettings } from '@humanlayer/db/tables/task-user-settings'
import { tasks } from '@humanlayer/db/tables/tasks'
import { userSettings } from '@humanlayer/db/tables/user-settings'
import type { NextStepSuggestion } from '@humanlayer/db/zodschemas/next-step'
import {
	rpiAction,
	singlePhaseImplementationInstructions,
	usesSinglePhaseImplementation,
} from '@humanlayer/schemas/effect/session/rpi-action'
import {
	AUTO_ADVANCE_SWITCHES,
	autoAdvancePolicy,
	rpiNextActions,
} from '@humanlayer/schemas/effect/session/workflow-progression'
import { and, asc, eq, exists, gt, gte, isNull, ne, not, notExists, or, sql } from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import { Effect } from 'effect'

import { createSessionForLaunch } from '../../../db/create-session-for-launch'
import type { AppRuntime } from '../../../effects/app-runtime'
import { OnboardingService } from '../../../effects/services/onboarding/onboarding.service'
import { Sentry } from '../../../instrument'
import logger from '../../../logger'

type AutoAdvanceColumn = (typeof AUTO_ADVANCE_SWITCHES)[keyof typeof AUTO_ADVANCE_SWITCHES]['column']

/** The auto-advance rules for a session's labels. The workflow table owns switches and next actions. */
function autoAdvanceRules(workflow: string, labels: ReadonlyArray<{ name: string }>) {
	return labels.flatMap(({ name }) => {
		const policy = name.startsWith('rpi:') ? autoAdvancePolicy(workflow, name) : null
		return policy
			? [
					{
						taskFlag: AUTO_ADVANCE_SWITCHES[policy.switch].column,
						phase: name.slice(4),
						artifact: policy.artifactType,
					},
				]
			: []
	})
}

const launchTitles = new Map([
	['research', 'Research'],
	['design', 'Design Discussion'],
	['design-prd', 'Product Requirements Doc'],
	['design-system', 'System Design'],
	['worktree-setup', 'Worktree Setup'],
	['implementation', 'Implementation'],
	['describe-pr', 'Describe PR'],
])

/**
 * Check if a session should auto-advance to the next phase.
 * Fires as a fire-and-forget after session transitions to ready_for_input.
 *
 * Iterates a config-driven transition table. For each transition, checks:
 * 1. Task has the transition's flag enabled (per-user override wins, falls back to task-level)
 * 2. Session has the matching label
 * 3. Completion detection — either artifact-based (artifactFrontmatterType set) or extraction-based
 *    (reads next_step_suggestions with a next_step_found entry; captures suggestedDirectory)
 * 4. No session with the dedup label already exists for this task
 *
 * First match wins (a session only has one RPI label).
 */
export async function checkAutoAdvance(
	db: PostgresJsDatabase,
	sessionId: string,
	organizationId: string,
	effectRuntime?: AppRuntime,
	turn?: { suggestion: NextStepSuggestion | null; sourcePhase: string; startedAt: bigint },
) {
	try {
		// Load session with task join — select both auto-advance flags.
		// Also LEFT JOIN task_user_settings for the session creator to resolve per-user overrides.
		const [session] = await db
			.select({
				id: sessions.id,
				task_id: sessions.task_id,
				labels: sessions.labels,
				created_at: sessions.created_at,
				archived: sessions.archived,
				working_directory: sessions.working_directory,
				host_id: sessions.host_id,
				permissions_mode: sessions.permissions_mode,
				model: sessions.model,
				effort: sessions.effort,
				fast_mode: sessions.fast_mode,
				provider: sessions.provider,
				coding_agent: sessions.coding_agent,
				resource_owner_user_id: sessions.resource_owner_user_id,
				created_by: sessions.created_by,
				task_auto_advance_questions: tasks.auto_advance_questions_to_research,
				task_auto_advance_research: tasks.auto_advance_research_to_design,
				task_auto_advance_plan_to_worktree: tasks.auto_advance_plan_to_worktree,
				task_auto_advance_worktree_to_impl: tasks.auto_advance_worktree_to_implementation,
				task_auto_advance_impl_to_pr: tasks.auto_advance_implementation_to_pr,
				task_workflow_type: tasks.workflow_type,
				task_worktree_timing: tasks.worktree_timing,
				user_auto_advance_questions: taskUserSettings.auto_advance_questions_to_research,
				user_auto_advance_research: taskUserSettings.auto_advance_research_to_design,
				user_auto_advance_plan_to_worktree: taskUserSettings.auto_advance_plan_to_worktree,
				user_auto_advance_worktree_to_impl: taskUserSettings.auto_advance_worktree_to_implementation,
				user_auto_advance_impl_to_pr: taskUserSettings.auto_advance_implementation_to_pr,
				task_slug: tasks.slug,
				task_name: tasks.name,
				user_default_model: userSettings.default_model,
			})
			.from(sessions)
			.leftJoin(tasks, eq(sessions.task_id, tasks.id))
			.leftJoin(
				taskUserSettings,
				and(
					eq(taskUserSettings.task_id, sessions.task_id),
					eq(taskUserSettings.user_id, sessions.created_by),
					eq(taskUserSettings.organization_id, organizationId),
				),
			)
			.leftJoin(
				userSettings,
				and(eq(userSettings.user_id, sessions.created_by), eq(userSettings.organization_id, organizationId)),
			)
			.where(and(eq(sessions.id, sessionId), eq(sessions.organization_id, organizationId)))
			.limit(1)

		if (!session || !session.task_id) {
			logger.debug({ sessionId }, 'Auto-advance: skipped — no session or no task_id')
			return
		}

		// Drizzle double-serializes JSONB, so labels may come back as a JSON string
		const rawLabels = session.labels ?? []
		const labels = (typeof rawLabels === 'string' ? JSON.parse(rawLabels) : rawLabels) as Array<{
			name: string
			title: string
		}>

		// Resolve effective auto-advance flags owner-aware, mirroring the UI's
		// useTaskSettings semantics so the backend read can't drift from what the
		// owner's toggle displays:
		//   - owner (creator === resource owner) → read the task-level flag and
		//     ignore the creator's own (incidental) task_user_settings row. Owner
		//     TUS auto-advance values are seeded with schema defaults by the
		//     create-time workspace-materialization insert and must not shadow the
		//     owner's actual task-level choices (CORE-1489).
		//   - non-owner → per-user override ?? task-level flag, so collaborators'
		//     overrides still win. A missing TUS row LEFT JOINs to null and falls
		//     through to the task-level flag.
		const isOwner = session.created_by === session.resource_owner_user_id
		const resolveFlag = (userVal: boolean | null, taskVal: boolean | null) =>
			isOwner ? taskVal : (userVal ?? taskVal)

		const taskFlags: Record<AutoAdvanceColumn, boolean | null> = {
			auto_advance_questions_to_research: resolveFlag(
				session.user_auto_advance_questions,
				session.task_auto_advance_questions,
			),
			auto_advance_research_to_design: resolveFlag(
				session.user_auto_advance_research,
				session.task_auto_advance_research,
			),
			auto_advance_plan_to_worktree: resolveFlag(
				session.user_auto_advance_plan_to_worktree,
				session.task_auto_advance_plan_to_worktree,
			),
			auto_advance_worktree_to_implementation: resolveFlag(
				session.user_auto_advance_worktree_to_impl,
				session.task_auto_advance_worktree_to_impl,
			),
			auto_advance_implementation_to_pr: resolveFlag(
				session.user_auto_advance_impl_to_pr,
				session.task_auto_advance_impl_to_pr,
			),
		}

		const [initialMessage] = await db
			.select({ content: conversationEvents.content })
			.from(conversationEvents)
			.where(
				and(
					eq(conversationEvents.session_id, sessionId),
					eq(conversationEvents.organization_id, organizationId),
					eq(conversationEvents.role, 'user'),
					eq(conversationEvents.event_type, 'message'),
					isNull(conversationEvents.parent_tool_use_id),
				),
			)
			.orderBy(asc(conversationEvents.created_at), asc(conversationEvents.id))
			.limit(1)
		const launchPrompt = initialMessage?.content ?? ''

		const workflow = session.task_workflow_type ?? 'rpi'
		for (const rule of autoAdvanceRules(workflow, labels)) {
			const allowedActions = rpiNextActions(workflow, rule.phase, session.task_worktree_timing)
			const currentExtraction = turn?.suggestion?.extraction
			const proposedAction =
				currentExtraction?.type === 'next_step_found' ? currentExtraction.nextStepType : undefined
			const target =
				proposedAction && allowedActions.includes(proposedAction) ? proposedAction : allowedActions[0]
			const action = target ? rpiAction(`rpi:${target}`) : null
			if (!action || (turn && turn.sourcePhase !== `rpi:${rule.phase}`)) continue
			const transition = {
				...rule,
				label: `rpi:${rule.phase}`,
				artifactFrontmatterType: rule.artifact,
				dedupLabel: action.label.name,
				launchLabel: action.label.name,
				launchLabelTitle: action.label.title,
				launchTitle: launchTitles.get(action.label.title) ?? action.label.title,
				skill: action.name,
				promptSuffix:
					action.label.title === 'worktree-setup'
						? '- just perform the task without checking with the user or confirming paths, use your best judgement'
						: undefined,
			}

			const matchesCurrentSuggestion =
				currentExtraction?.type === 'next_step_found' &&
				`rpi:${currentExtraction.nextStepType}` === transition.skill
			if (transition.label === 'rpi:implementation' && usesSinglePhaseImplementation(launchPrompt)) continue
			if (turn && !transition.artifactFrontmatterType && !matchesCurrentSuggestion) continue

			// Condition 1: Task has auto-advance flag enabled for this transition
			if (!taskFlags[transition.taskFlag]) {
				continue
			}

			// Condition 2: Session has the matching label
			if (!labels.some((l) => l.name === transition.label)) {
				continue
			}

			logger.debug(
				{ sessionId, taskId: session.task_id, transition: transition.taskFlag },
				'Auto-advance: matched transition, checking artifact and dedup',
			)

			// Condition 3: Completion detection — artifact-based or extraction-based
			let suggestedDirectory: string | undefined

			if (transition.artifactFrontmatterType) {
				// Artifact-based: Task has an artifact with matching frontmatter type
				// Drizzle double-serializes JSONB, so frontmatter is stored as a JSON string.
				// Unwrap with #>> '{}' to get the inner text, cast back to jsonb, then extract 'type'.
				let writeEvidence
				if (turn) {
					const recentOperations = and(
						eq(artifactOperationsLog.artifact_id, artifacts.id),
						eq(artifactOperationsLog.organization_id, organizationId),
						gte(artifactOperationsLog.created_at, turn.startedAt),
					)
					const sessionWrite = exists(
						db
							.select({ id: artifactOperationsLog.id })
							.from(artifactOperationsLog)
							.where(
								and(
									recentOperations,
									eq(artifactOperationsLog.session_id, sessionId),
									ne(artifactOperationsLog.operation_type, 'Read'),
								),
							),
					)
					// Fall back only when no operation was logged. A read-sync also updates the timestamp.
					writeEvidence = matchesCurrentSuggestion
						? or(
								sessionWrite,
								and(
									gte(artifacts.last_updated_at, turn.startedAt),
									notExists(
										db
											.select({ id: artifactOperationsLog.id })
											.from(artifactOperationsLog)
											.where(recentOperations),
									),
								),
							)
						: sessionWrite
				}
				const [artifact] = await db
					.select({ id: artifacts.id })
					.from(artifacts)
					.where(
						and(
							eq(artifacts.task_id, session.task_id),
							eq(artifacts.is_deleted, false),
							turn && eq(artifacts.organization_id, organizationId),
							writeEvidence,
							eq(
								sql`(${artifacts.frontmatter} #>> '{}')::jsonb ->> 'type'`,
								transition.artifactFrontmatterType,
							),
						),
					)
					.limit(1)

				if (!artifact) {
					logger.debug(
						{ sessionId, taskId: session.task_id, type: transition.artifactFrontmatterType },
						'Auto-advance: skipped — no artifact with matching frontmatter type',
					)
					continue
				}
			} else if (currentExtraction?.type === 'next_step_found') {
				suggestedDirectory = currentExtraction.suggestedDirectory
			} else {
				// Legacy callers can check the persisted next step without a fresh turn result.
				// Extraction-based: Session has next_step_suggestions with a next_step_found entry
				const [currentSession] = await db
					.select({ next_step_suggestions: sessions.next_step_suggestions })
					.from(sessions)
					.where(eq(sessions.id, sessionId))
					.limit(1)

				const nextStepSuggestions = currentSession?.next_step_suggestions
				const rawSuggestions = (
					typeof nextStepSuggestions === 'string' ? JSON.parse(nextStepSuggestions) : nextStepSuggestions
				) as Array<{ extraction?: { type: string; suggestedDirectory?: string } }> | null

				const nextStepEntry = rawSuggestions?.find((s) => s.extraction?.type === 'next_step_found')

				if (!nextStepEntry) {
					logger.debug(
						{ sessionId, taskId: session.task_id },
						'Auto-advance: skipped — no next_step_found in extraction results',
					)
					continue
				}

				// Extract suggestedDirectory for cross-worktree handoff
				suggestedDirectory = nextStepEntry.extraction?.suggestedDirectory
			}

			// Condition 4: No session with the target label already exists (deduplication)
			// Drizzle double-serializes JSONB, so we fetch sessions and deserialize labels in JS.
			// Mirror the frontend's useExistingSessionForNextStep filter: only siblings created
			// *after* the source session and not archived count as blocking, so a rewound (newer)
			// source can still auto-advance past an older labeled sibling.
			const siblingRows = await db
				.select({ id: sessions.id, labels: sessions.labels })
				.from(sessions)
				.where(
					and(
						eq(sessions.task_id, session.task_id),
						eq(sessions.organization_id, organizationId),
						not(eq(sessions.archived, true)),
						gt(sessions.created_at, session.created_at),
					),
				)

			const hasDedupLabel = siblingRows.some((row) => {
				const rawLabels = row.labels ?? []
				const parsed = (typeof rawLabels === 'string' ? JSON.parse(rawLabels) : rawLabels) as Array<{
					name: string
				}>
				return parsed.some((l) => l.name === transition.dedupLabel)
			})

			if (hasDedupLabel) {
				logger.debug(
					{ sessionId, taskId: session.task_id, dedupLabel: transition.dedupLabel },
					'Auto-advance: skipped — session with dedup label already exists',
				)
				continue
			}

			// All conditions met — auto-launch next phase session
			const taskSlug = session.task_slug || session.task_name
			const taskPrompt = `for .humanlayer/tasks/${taskSlug}`
			let prompt = `use the ${transition.skill} skill`
			if (action.label.title === 'implementation') {
				prompt += ` ${singlePhaseImplementationInstructions()}

Use the artifacts ${taskPrompt}.`
			} else {
				prompt += ` ${taskPrompt}`
			}
			if (transition.promptSuffix) prompt += ` ${transition.promptSuffix}`

			logger.info(
				{ sessionId, taskId: session.task_id, taskSlug, transition: transition.taskFlag },
				`Auto-advancing: ${transition.label} → ${transition.launchTitle}`,
			)
			const currentTaskId = session.task_id

			const lockedSourceSession = await db.transaction(async (tx) => {
				await tx
					.select({ id: tasks.id })
					.from(tasks)
					.where(and(eq(tasks.id, currentTaskId), eq(tasks.organization_id, organizationId)))
					.limit(1)
					.for('no key update')

				const [currentSession] = await tx
					.select({
						task_id: sessions.task_id,
						resource_owner_user_id: sessions.resource_owner_user_id,
						created_by: sessions.created_by,
						working_directory: sessions.working_directory,
						host_id: sessions.host_id,
						coding_agent: sessions.coding_agent,
						provider: sessions.provider,
						model: sessions.model,
						effort: sessions.effort,
						fast_mode: sessions.fast_mode,
						permissions_mode: sessions.permissions_mode,
					})
					.from(sessions)
					.where(and(eq(sessions.id, sessionId), eq(sessions.organization_id, organizationId)))
					.limit(1)
					.for('no key update')

				if (!currentSession || currentSession.task_id !== currentTaskId) return null

				await createSessionForLaunch(tx, {
					taskId: currentSession.task_id,
					organizationId,
					resourceOwnerUserId: currentSession.resource_owner_user_id,
					createdBy: currentSession.created_by,
					title: session.task_name
						? `${transition.launchLabelTitle}: ${session.task_name}`
						: transition.launchLabelTitle,
					prompt,
					workingDirectory: suggestedDirectory || currentSession.working_directory,
					hostId: currentSession.host_id,
					codingAgent: currentSession.coding_agent ?? 'claude',
					provider: currentSession.provider ?? 'anthropic',
					model: currentSession.model ?? session.user_default_model ?? 'opus',
					effort: currentSession.effort ?? undefined,
					fastMode: currentSession.fast_mode ?? undefined,
					permissionsMode: currentSession.permissions_mode ?? 'default',
					labels: [{ name: transition.launchLabel, title: transition.launchLabelTitle }],
				})
				return currentSession
			})

			if (!lockedSourceSession) {
				logger.debug({ sessionId }, 'Auto-advance: skipped because the source session moved tasks')
				return
			}

			// Fire-and-forget onboarding "implementation started" milestone when
			// auto-advance launches an implementation session. The service no-ops for
			// any other label. effectRuntime is optional so existing callers/tests that
			// don't wire it keep working; failures are swallowed to Sentry.
			if (effectRuntime && transition.launchLabel === 'rpi:implementation') {
				const onboardingSource = 'daemon.sessions.check-auto-advance'
				effectRuntime.runFork(
					Effect.gen(function* () {
						const onboarding = yield* OnboardingService
						yield* onboarding.recordImplementationStarted({
							userId: lockedSourceSession.resource_owner_user_id,
							sessionId,
							taskId: session.task_id,
							label: { name: transition.launchLabel, title: transition.launchLabelTitle },
							source: 'auto_advance',
						})
					}).pipe(
						Effect.catch((err) =>
							Effect.sync(() => {
								Sentry.captureException(err, {
									tags: { error_type: 'onboarding_detached_failure', source: onboardingSource },
									extra: {
										userId: lockedSourceSession.resource_owner_user_id,
										sessionId,
										source: onboardingSource,
									},
								})
							}),
						),
					),
				)
			}

			// Update task default_working_directory to match the worktree path
			// so future manual sessions default to the new directory
			if (suggestedDirectory && session.task_id) {
				await db
					.update(tasks)
					.set({ default_working_directory: suggestedDirectory })
					.where(eq(tasks.id, session.task_id))
			}

			// Disable the auto-advance flag for this transition so it does not silently
			// re-fire on future rewinds and so the toggle visibly turns off for the creator.
			// Mirror the UI's owner-vs-override write semantics (useTaskSettings):
			//   - owner → flip the task-level flag
			//   - non-owner with an existing override row → flip that row's flag
			//   - non-owner without a row → insert an override copying the resolved flags
			// Best-effort: a failure here must never undo or mask the successful creation.
			try {
				if (isOwner) {
					await db
						.update(tasks)
						.set({ [transition.taskFlag]: false })
						.where(eq(tasks.id, session.task_id))
				} else {
					// A task_user_settings row exists for the creator iff the LEFT JOIN
					// returned a non-null per-user flag (all columns are NOT NULL).
					const hasUserSettingsRow =
						session.user_auto_advance_questions !== null ||
						session.user_auto_advance_research !== null ||
						session.user_auto_advance_plan_to_worktree !== null ||
						session.user_auto_advance_worktree_to_impl !== null ||
						session.user_auto_advance_impl_to_pr !== null

					if (hasUserSettingsRow) {
						await db
							.update(taskUserSettings)
							.set({ [transition.taskFlag]: false })
							.where(
								and(
									eq(taskUserSettings.task_id, session.task_id),
									eq(taskUserSettings.user_id, session.created_by),
									eq(taskUserSettings.organization_id, organizationId),
								),
							)
					} else {
						// Insert a new override copying the current resolved flags, with
						// this transition's flag forced to false.
						await db.insert(taskUserSettings).values({
							task_id: session.task_id,
							user_id: session.created_by,
							organization_id: organizationId,
							auto_advance_questions_to_research:
								transition.taskFlag === 'auto_advance_questions_to_research'
									? false
									: (taskFlags.auto_advance_questions_to_research ?? false),
							auto_advance_research_to_design:
								transition.taskFlag === 'auto_advance_research_to_design'
									? false
									: (taskFlags.auto_advance_research_to_design ?? false),
							auto_advance_plan_to_worktree:
								transition.taskFlag === 'auto_advance_plan_to_worktree'
									? false
									: (taskFlags.auto_advance_plan_to_worktree ?? false),
							auto_advance_worktree_to_implementation:
								transition.taskFlag === 'auto_advance_worktree_to_implementation'
									? false
									: (taskFlags.auto_advance_worktree_to_implementation ?? false),
							auto_advance_implementation_to_pr:
								transition.taskFlag === 'auto_advance_implementation_to_pr'
									? false
									: (taskFlags.auto_advance_implementation_to_pr ?? false),
						})
					}
				}
			} catch (err) {
				logger.warn(
					{ err, sessionId, taskFlag: transition.taskFlag },
					'Auto-advance: failed to disable flag after creation',
				)
				Sentry.captureException(err, {
					tags: { error_type: 'auto_advance_disable_flag' },
					extra: { sessionId, taskFlag: transition.taskFlag },
				})
			}

			logger.info(
				{ sessionId, taskId: session.task_id },
				`Auto-advance: ${transition.launchTitle} session created successfully`,
			)
			return // First match wins
		}

		logger.debug({ sessionId }, 'Auto-advance: no matching transition found')
	} catch (err) {
		logger.error({ err, sessionId }, 'Auto-advance check failed')
		Sentry.captureException(err, {
			tags: { error_type: 'auto_advance' },
			extra: { sessionId },
		})
	}
}
