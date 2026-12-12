import { permissionsModeSchema } from '@humanlayer/db/tables/sessions'
import { and, eq, isNull, useLiveQuery } from '@tanstack/react-db'
import { createFileRoute } from '@tanstack/react-router'
import { useAuth } from '@workos-inc/authkit-react'
import type { ReactNode } from 'react'
import z from 'zod/v4'

import { DraftLauncher, type ExistingDraft } from '@/components/DraftLauncher'
import { useSync } from '@/components/providers/SyncProvider'
import { useSettingsStore } from '@/hooks/stores/settingsStore'
import { useHomeDirectory } from '@/hooks/use-home-directory'
import { useMinimalistLayout } from '@/hooks/use-minimalist-layout'
import { resolveDraftWorkingDirectory } from '@/lib/draft-working-directory'
import { useMinimalistDark } from '@/minimalist/lib/color-scheme'
import { handoffNotes, isHandoffExcerpt } from '@/utils/rpi-handoff'

// Search params schema for draft editing
const DraftSearchSchema = z.object({
	draftId: z.string().uuid().optional(),
	taskId: z.string().uuid().optional(),
	// New fields for next step pre-population
	prompt: z.string().optional(),
	slashCommand: z.string().optional(),
	workflowHandoff: z.boolean().optional(),
	hostId: z.string().optional(),
	localAgent: z.enum(['claude', 'codex']).optional(),
	sourceSessionId: z.uuid().optional(),
	title: z.string().optional(),
	workingDirectory: z.string().optional(),
	permissionsMode: permissionsModeSchema.optional(),
	model: z
		.string()
		.min(1)
		.max(100)
		.describe('A model id the host runtime accepts; the daemon rejects unknown ids at launch')
		.optional(),
	updateTaskDir: z.boolean().optional(),
	diffCommentDeliveryMode: z.enum(['send', 'send-and-resolve']).optional(),
	diffCommentRootIds: z.array(z.uuid()).optional(),
})

export const Route = createFileRoute('/_app/sessions/draft')({
	component: RouteComponent,
	validateSearch: DraftSearchSchema,
})

// Wrapper component that fetches draft data and renders the form with a key
function RouteComponent() {
	const {
		draftId,
		taskId,
		prompt,
		slashCommand,
		workflowHandoff,
		hostId,
		sourceSessionId,
		title,
		localAgent,
		workingDirectory,
		permissionsMode,
		model,
		updateTaskDir,
		diffCommentDeliveryMode,
		diffCommentRootIds,
	} = Route.useSearch()
	const {
		sessionsCollection,
		eventsCollection,
		tasksCollection,
		taskUserSettingsCollection,
		taskWorkspaceSetupForHostCollection,
	} = useSync()
	const minimalist = useMinimalistLayout()
	const { user } = useAuth()
	const defaultDirectory = useSettingsStore((s) => s.defaultDirectory)
	const homeDirectory = useHomeDirectory()

	// Load draft if draftId is provided
	const { data: draftData } = useLiveQuery(
		(q) => {
			if (!draftId) return undefined
			return q.from({ sessions: sessionsCollection }).where(({ sessions }) => eq(sessions.id, draftId))
		},
		[sessionsCollection, draftId],
	)

	const existingDraft = draftData?.[0] as ExistingDraft | undefined
	const source = useLiveQuery(
		(q) => {
			if (!sourceSessionId || !taskId) return undefined
			return q
				.from({ sessions: sessionsCollection })
				.where(({ sessions }) => and(eq(sessions.id, sourceSessionId), eq(sessions.task_id, taskId)))
		},
		[sessionsCollection, sourceSessionId, taskId],
	)

	const fromSession = source.data?.[0]
	// A new hand-off (not a saved draft) seeds the launcher once from its source session; see the key below.
	const seedsOnce = Boolean(workflowHandoff && !draftId)
	const handoffSourceId = seedsOnce ? fromSession?.id : undefined
	const lastUser = useLastHandoffMessage(eventsCollection, handoffSourceId, 'user')
	const lastAssistant = useLastHandoffMessage(eventsCollection, handoffSourceId, 'assistant')

	// Load task if taskId is provided (to get default_working_directory)
	const taskQuery = useLiveQuery(
		(q) => {
			if (!taskId) return undefined
			return q.from({ tasks: tasksCollection }).where(({ tasks }) => eq(tasks.id, taskId))
		},
		[tasksCollection, taskId],
	)

	const task = taskQuery.data?.[0]

	// Load user's task settings if taskId is provided
	const settingsQuery = useLiveQuery(
		(q) => {
			if (!taskId || !user?.id) return undefined
			return q
				.from({ settings: taskUserSettingsCollection })
				.where(({ settings }) => and(eq(settings.task_id, taskId), eq(settings.user_id, user.id)))
		},
		[taskUserSettingsCollection, taskId, user?.id],
	)
	const userTaskSettings = settingsQuery.data?.[0]
	const workspaceQuery = useLiveQuery(
		(q) => {
			if (!taskId || !userTaskSettings?.host_id) return undefined
			return q
				.from({ setup: taskWorkspaceSetupForHostCollection })
				.where(({ setup }) => and(eq(setup.task_id, taskId), eq(setup.host_id, userTaskSettings.host_id)))
		},
		[taskWorkspaceSetupForHostCollection, taskId, userTaskSettings?.host_id],
	)

	// Resolve working directory with priority:
	// 1. Existing draft's working directory (editing a draft)
	// 2. Explicit query param (e.g., from "proceed to implement" button)
	// 3. User's task settings for this task
	// 4. Task's default working directory (only for task owners)
	// 5. Multi-repo workspace primary repo under the user's local base
	// 6. User's default directory from settings
	const resolvedWorkingDirectory = resolveDraftWorkingDirectory({
		existingDraft,
		workingDirectoryParam: workingDirectory,
		userTaskSettings,
		task: task
			? { ...task, workspace_spec: task.workspace_spec ?? null, workspace_state: task.workspace_state ?? null }
			: null,
		userId: user?.id,
		defaultDirectory,
		homeDirectory,
		workspaceSetupState: workspaceQuery.data?.[0]?.workspace_setup_state ?? null,
	})

	// Because a hand-off seeds once, wait for everything that seeds it: the source session's excerpts
	// and every input the working-directory resolver reads.
	const seedQueries = [taskQuery, settingsQuery, workspaceQuery, lastUser, lastAssistant]
	const loadingSource = Boolean(sourceSessionId && taskId && !source.isReady && !source.isError)
	if (loadingSource || (seedsOnce && seedQueries.some((query) => !query.isReady && !query.isError)))
		return <p role="status">{workflowHandoff ? 'Loading handoff…' : 'Loading session settings…'}</p>

	const draftPrompt = handoffSourceId
		? handoffNotes({
				prompt,
				taskSlug: task?.slug,
				userMessage: lastUser.excerpt,
				assistantUpdate: lastAssistant.excerpt,
			})
		: prompt

	// Use key to reset form state when draft or search params change
	// This avoids useEffect for initial value setup - when key changes, React resets component state
	// A draft that isn't a hand-off includes the resolved directory, so it remounts when task data loads.
	// A hand-off seeds the editor once, after the gate above, and keeps its identity through live updates.
	const keyParts = [
		existingDraft?.id ?? '',
		taskId ?? '',
		prompt ?? '',
		slashCommand ?? '',
		workflowHandoff ? 'workflowHandoff' : '',
		hostId ?? '',
		localAgent ?? '',
		sourceSessionId ?? '',
		title ?? '',
		seedsOnce ? '' : resolvedWorkingDirectory,
		permissionsMode ?? '',
		model ?? '',
		updateTaskDir ? 'updateTaskDir' : '',
		diffCommentDeliveryMode ?? '',
		diffCommentRootIds?.join(',') ?? '',
	].filter(Boolean)
	const key = keyParts.length > 0 ? keyParts.join('-') : 'new'
	const launcher = (
		<DraftLauncher
			key={key}
			existingDraft={existingDraft ?? null}
			draftId={draftId}
			taskId={taskId}
			initialPrompt={draftPrompt}
			initialSlashCommand={slashCommand}
			workflowHandoff={workflowHandoff}
			initialHostId={hostId}
			localAgent={localAgent}
			sourceSession={fromSession}
			initialTitle={title}
			initialWorkingDirectory={resolvedWorkingDirectory}
			initialPermissionsMode={permissionsMode}
			initialModel={model}
			initialUpdateTaskDir={updateTaskDir}
			diffCommentDeliveryMode={diffCommentDeliveryMode}
			diffCommentRootIds={diffCommentRootIds}
		/>
	)
	return minimalist ? <MinimalistHandoff>{launcher}</MinimalistHandoff> : launcher
}

/** How many recent messages per role to look through for one that can be quoted. */
const HANDOFF_EXCERPT_WINDOW = 12

/**
 * The newest message of `role` in the source session that can be quoted in hand-off notes. The
 * excerpt filter runs in the browser, so the query fetches a bounded window and filters that.
 */
function useLastHandoffMessage(
	eventsCollection: ReturnType<typeof useSync>['eventsCollection'],
	handoffSourceId: string | undefined,
	role: 'user' | 'assistant',
) {
	const query = useLiveQuery(
		(q) => {
			if (!handoffSourceId) return undefined
			return q
				.from({ events: eventsCollection })
				.where(({ events }) =>
					and(
						eq(events.session_id, handoffSourceId),
						eq(events.event_type, 'message'),
						eq(events.role, role),
						isNull(events.parent_tool_use_id),
					),
				)
				.orderBy(({ events }) => events.created_at, 'desc')
				.orderBy(({ events }) => events.id, 'desc')
				.limit(HANDOFF_EXCERPT_WINDOW)
		},
		[eventsCollection, handoffSourceId, role],
	)
	const excerpt = query.data?.find((event) => isHandoffExcerpt(role, event.content))?.content ?? null
	return { isReady: query.isReady, isError: query.isError, excerpt }
}

function MinimalistHandoff({ children }: { children: ReactNode }) {
	const dark = useMinimalistDark()
	return (
		<div
			data-theme={dark ? 'framer-dark' : 'framer-light'}
			className="minimalist-shared shared-handoff flex min-w-0 flex-1 bg-background text-foreground"
		>
			{children}
		</div>
	)
}
