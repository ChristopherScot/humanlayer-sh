import { resolveEffectiveContextWindow } from '@humanlayer/schemas/effect/model-context'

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

/** Statuses in which the old UI's session view treats the agent as busy, so it offers no new session. */
const BUSY_STATUSES = new Set(['running', 'launching', 'interrupt_requested', 'waiting_for_agent', 'resuming'])

/**
 * Whether the old UI's "Iterate in new session" applies: the session is past the context warning
 * and its agent isn't busy. The hotkey and the command palette both offer it.
 */
export function canContinueInNewSession(
	session:
		| { status: string; context_window_tokens?: number | null; provider?: string | null; model?: string | null }
		| null
		| undefined,
): boolean {
	return !!session && isPastContextWarning(session) && !BUSY_STATUSES.has(session.status)
}

export const CONTEXT_WARNING_HIDE_MS = 7 * 24 * 60 * 60 * 1000

export function isContextWarningShown(
	settings: { contextWarningEnabled: boolean; contextWarningHiddenUntil: number | null },
	now: number,
): boolean {
	if (!settings.contextWarningEnabled) return false
	return settings.contextWarningHiddenUntil === null || now >= settings.contextWarningHiddenUntil
}
