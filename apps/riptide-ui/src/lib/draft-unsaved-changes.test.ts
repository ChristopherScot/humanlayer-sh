import { describe, expect, it } from 'vitest'

import { unsavedDraftAction } from './draft-unsaved-changes'

const handoff = { title: '', text: '/rpi:create-program-design Review the artifacts', taskId: 'task' }

describe('unsavedDraftAction', () => {
	// Discard resets the form to what the draft opened with, then leaves. A hand-off draft opens with
	// seeded text, so asking "is there content?" opened an "Unsaved changes" dialog after Discard.
	it('asks nothing after Discard resets a seeded hand-off draft', () => {
		expect(unsavedDraftAction({ ...handoff }, handoff, false)).toBe('none')
	})

	it('asks before leaving a new draft whose title, prompt or task changed', () => {
		expect(unsavedDraftAction({ ...handoff, title: 'Program design' }, handoff, false)).toBe('prompt')
		expect(unsavedDraftAction({ ...handoff, text: `${handoff.text} and the tests` }, handoff, false)).toBe('prompt')
		expect(unsavedDraftAction({ ...handoff, taskId: null }, handoff, false)).toBe('prompt')
	})

	it('saves a changed saved draft without asking, and leaves an unchanged one alone', () => {
		expect(unsavedDraftAction({ ...handoff, title: 'Program design' }, handoff, true)).toBe('auto-save')
		expect(unsavedDraftAction({ ...handoff }, handoff, true)).toBe('none')
	})

	it('ignores whitespace-only edits', () => {
		expect(unsavedDraftAction({ ...handoff, text: `${handoff.text}  ` }, handoff, false)).toBe('none')
	})
})
