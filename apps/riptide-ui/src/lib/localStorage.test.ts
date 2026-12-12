import { beforeEach, expect, it } from 'vitest'

import { clearLegacyLocalStorage } from './localStorage'

beforeEach(() => localStorage.clear())

it('removes the next-step card keys the minimalist UI used to write, and keeps the rest', () => {
	localStorage.setItem('hl-min-next-step-hidden-session-a', 'false')
	localStorage.setItem('hl-min-next-step-hidden-session-b-agent-/rpi:create-plan', 'true')
	localStorage.setItem('hl-min-theme', '"dark"')

	clearLegacyLocalStorage()

	expect(localStorage.getItem('hl-min-next-step-hidden-session-a')).toBeNull()
	expect(localStorage.getItem('hl-min-next-step-hidden-session-b-agent-/rpi:create-plan')).toBeNull()
	expect(localStorage.getItem('hl-min-theme')).toBe('"dark"')
})
