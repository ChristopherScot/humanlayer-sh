import { resolveEffectiveContextWindow } from '@humanlayer/schemas/effect/model-context'

import { isTransitionalStatus } from '@/lib/session-transitional-status'

export const CONTEXT_WARNING_TOKEN_THRESHOLD = 100_000 // Haiku (~168k window)
export const CONTEXT_WARNING_TOKEN_THRESHOLD_LARGE = 200_000 // 1M / codex / GPT-5 models

/**
 * Model-aware context-window warning threshold.
 *
 * Derives the warning tier from the shared effective context-window resolver
 * classification so the warning and the percentage badge never disagree about
 * what counts as a "large" model. Large-context models (1M / codex / GPT-5,
 * effective window > 168k) warn at 200k; everything else warns at 100k.
 */
export function getContextWarningThreshold(provider?: string | null, model?: string | null): number {
	return resolveEffectiveContextWindow({ provider, model }) > 168_000
		? CONTEXT_WARNING_TOKEN_THRESHOLD_LARGE
		: CONTEXT_WARNING_TOKEN_THRESHOLD
}

/**
 * Whether a session has used enough of its context window that continuing in a new session is worth
 * offering. The threshold is the same one the context warning uses.
 */
export function isPastContextWarning(
	session:
		| { context_window_tokens?: number | null; provider?: string | null; model?: string | null }
		| null
		| undefined,
): boolean {
	const tokens = session?.context_window_tokens
	return tokens != null && tokens >= getContextWarningThreshold(session?.provider, session?.model)
}

/**
 * Whether the session is past the context warning and its agent is idle: not running a turn and
 * not starting, resuming or being interrupted. The old UI offers "Iterate in new session" then,
 * when the caller's own permissions allow it.
 */
export function isIdlePastContextWarning(
	session:
		| { status: string; context_window_tokens?: number | null; provider?: string | null; model?: string | null }
		| null
		| undefined,
): boolean {
	return (
		!!session &&
		isPastContextWarning(session) &&
		session.status !== 'running' &&
		!isTransitionalStatus(session.status)
	)
}

export const CONTEXT_WARNING_HIDE_MS = 7 * 24 * 60 * 60 * 1000

export function isContextWarningShown(
	settings: { contextWarningEnabled: boolean; contextWarningHiddenUntil: number | null },
	now: number,
): boolean {
	if (!settings.contextWarningEnabled) return false
	return settings.contextWarningHiddenUntil === null || now >= settings.contextWarningHiddenUntil
}
