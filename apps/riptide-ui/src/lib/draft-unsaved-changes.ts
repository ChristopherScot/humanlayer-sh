/** The parts of a draft that count as the user's work when they leave it. */
export type DraftContent = { title: string; text: string; taskId: string | null }

/**
 * What to do with a draft the user is leaving. Only changes count: the baseline is what the draft
 * opened with (its saved values, or what a link or hand-off seeded), because seeded content can be
 * produced again. So leaving an untouched draft, or one Discard reset to that baseline, asks nothing.
 * A saved draft keeps its changes without asking; a new one asks.
 */
export function unsavedDraftAction(
	current: DraftContent,
	opened: DraftContent,
	isSavedDraft: boolean,
): 'auto-save' | 'prompt' | 'none' {
	const changed =
		current.title.trim() !== opened.title.trim() ||
		current.text.trim() !== opened.text.trim() ||
		current.taskId !== opened.taskId
	if (!changed) return 'none'
	return isSavedDraft ? 'auto-save' : 'prompt'
}
