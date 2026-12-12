import { isPastContextWarning } from '@/lib/context-warning'
import { isTransitionalStatus } from '@/lib/session-transitional-status'
import { hasIterationPhase } from '@/utils/rpi-handoff'

type IterableSession = {
	task_id?: string | null
	labels?: unknown
	status: string
	context_window_tokens?: number | null
	provider?: string | null
	model?: string | null
}

/**
 * Whether the session's work can be iterated in a new session: it belongs to a task, and its
 * phase has an iterate command (`iterateCommand`, from `iterationHandoff`) or is an iteration phase.
 */
export function canIterateInNewSession(
	session: Pick<IterableSession, 'task_id' | 'labels'> | null | undefined,
	iterateCommand: string | null,
): boolean {
	return Boolean(session?.task_id && (iterateCommand || hasIterationPhase(session.labels)))
}

/**
 * Whether to offer iterating in a new session now: it can be, the agent is idle, and the session is
 * past the context warning.
 */
export function shouldOfferIterateInNewSession(
	session: IterableSession | null | undefined,
	iterateCommand: string | null,
): boolean {
	return (
		!!session &&
		canIterateInNewSession(session, iterateCommand) &&
		session.status !== 'running' &&
		!isTransitionalStatus(session.status) &&
		isPastContextWarning(session)
	)
}
