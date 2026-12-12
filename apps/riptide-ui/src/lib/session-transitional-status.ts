import type { SessionStatus } from '@humanlayer/schemas/effect/session/session-status'

/** Statuses in which the agent is starting, resuming or being interrupted: between turns, not idle. */
const TRANSITIONAL_STATUSES: ReadonlySet<string> = new Set<SessionStatus>([
	'launching',
	'resuming',
	'interrupt_requested',
])

export function isTransitionalStatus(status: string | null | undefined): boolean {
	return status != null && TRANSITIONAL_STATUSES.has(status)
}
