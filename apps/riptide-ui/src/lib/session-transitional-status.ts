import { SESSION_STATUSES_TRANSITIONAL } from '@humanlayer/schemas/effect/session/session-status'

const TRANSITIONAL: ReadonlySet<string> = new Set(SESSION_STATUSES_TRANSITIONAL)

/** Whether a session status, as read from a synced row, is one of SESSION_STATUSES_TRANSITIONAL. */
export function isTransitionalStatus(status: string | null | undefined): boolean {
	return status != null && TRANSITIONAL.has(status)
}
