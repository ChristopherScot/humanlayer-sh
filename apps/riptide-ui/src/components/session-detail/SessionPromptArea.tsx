import { Button } from '@humanlayer/ui/components/button'
import { useNavigate } from '@tanstack/react-router'

import { ContinueSessionInput } from '@/components/ContinueSessionInput'
import { useSessionDetail } from '@/components/session-detail/session-detail-context'
import { SessionQueuedMessages } from '@/components/session-detail/SessionQueuedMessages'
import { useExistingSessionForNextStep } from '@/hooks/live-queries/useExistingSessionForNextStep'
import { useSharedResponseOptions } from '@/hooks/session-detail/use-response-editor-collaboration'
import { useSessionQueuedMessages } from '@/hooks/useSessionQueuedMessages'
import { cn } from '@/lib/utils'
import { getLatestInvokedRpiPhase } from '@/utils/phase-tips'
import {
	currentNextStep,
	handoffActionTitle,
	handoffDraftSearch,
	manualDraftAdvance,
	workflowHandoffPhase,
} from '@/utils/rpi-handoff'

/**
 * The input area below the conversation stream: the queued-messages pane and
 * the continue-session editor, or the read-only notice for shared sessions.
 */
export function SessionPromptArea({ isConversationAbove = true }: { isConversationAbove?: boolean }) {
	const { accessLevel, sessionId, session, canSendPrompt, isRunning } = useSessionDetail()
	const collaborationOptions = useSharedResponseOptions(session, canSendPrompt)
	const canViewSession = accessLevel !== 'no_access'
	// A non-empty queue docks flush on top of the editor as one composer unit:
	// no gap between them, and the editor drops its top rounding.
	const { count } = useSessionQueuedMessages(canViewSession ? sessionId : undefined)
	const hasQueuedMessages = count > 0
	const isBelowStatusBar = isConversationAbove && isRunning

	// Session access levels describe prompt/task capability, not the shared
	// document's organization-reader policy. Never hide an eligible viewer just
	// because prompt access is absent (or was revoked).
	if (!canViewSession && !collaborationOptions) return null

	return (
		<>
			{canViewSession && <SessionQueuedMessages />}
			<div className={cn('shrink-0', !hasQueuedMessages && !isBelowStatusBar && 'pt-4')}>
				<ManualPhaseAdvance />
				<ContinueSessionInput
					collaborationOptions={collaborationOptions}
					className={hasQueuedMessages ? 'rounded-t-none' : undefined}
				/>
			</div>
		</>
	)
}

function ManualPhaseAdvance() {
	const { session, autoAdvance, conversation, canSendPromptToHost } = useSessionDetail()
	const task = autoAdvance.currentTask
	if (
		!task ||
		!canSendPromptToHost ||
		session.status !== 'ready_for_input' ||
		currentNextStep(session.next_step_suggestions) ||
		conversation.pendingApprovalEventIds.length
	)
		return null

	const phase = workflowHandoffPhase(session.labels, getLatestInvokedRpiPhase(conversation.events))
	const action = manualDraftAdvance(phase, task.workflow_type, task.worktree_timing)
	if (!action) return null
	return <ManualAdvanceButton session={session} taskId={task.id} action={action} />
}

function ManualAdvanceButton({
	session,
	taskId,
	action,
}: {
	session: ReturnType<typeof useSessionDetail>['session']
	taskId: string
	action: NonNullable<ReturnType<typeof manualDraftAdvance>>
}) {
	const navigate = useNavigate()
	const target = action.label.name === 'rpi:implementation' ? null : action.label.name
	const sibling = useExistingSessionForNextStep(taskId, target, session.created_at, session.id)
	if (target && (!sibling.isReady || sibling.siblingSessionId)) return null

	return (
		<div className="mb-2 flex items-center gap-3 px-4">
			<span className="text-sm text-muted-foreground">If this phase is complete</span>
			<Button
				variant="outline"
				size="sm"
				onClick={() =>
					void navigate({
						to: '/sessions/draft',
						search: handoffDraftSearch({
							intent: 'advance',
							action: `/${action.name}`,
							taskId,
							sourceSessionId: session.id,
							hostId: session.host_id,
							workingDirectory: session.working_directory,
							permissionsMode: session.permissions_mode,
						}),
					})
				}
			>
				{handoffActionTitle(action)}
			</Button>
		</div>
	)
}
