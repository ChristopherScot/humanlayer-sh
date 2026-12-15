import { isPhaseLabel, phaseNames } from '@humanlayer/schemas/effect/session/phase-catalog'

import { sessionName } from '@/minimalist/lib/session-name'

/** The RPI phase a session belongs to, from its labels; null for freeform sessions. */
export function phaseOf(session: { labels?: unknown }): string | null {
	if (!Array.isArray(session.labels)) return null
	for (const label of session.labels) {
		const name = (label as { name?: unknown }).name
		if (isPhaseLabel(name)) return capitalize(phaseNames(name).short)
	}
	return null
}

/** The chapter name shown in the title bar: phase, session name/summary, then its order. */
export function chapterName(
	session: { labels?: unknown; title?: string | null; summary?: string | null },
	index: number,
): string {
	return phaseOf(session) ?? sessionName(session, `Session ${index + 1}`)
}

function capitalize(name: string) {
	return name.charAt(0).toUpperCase() + name.slice(1)
}
