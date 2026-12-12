import { act, renderHook } from '@testing-library/react'
import { expect, it } from 'vitest'

import { useStateWithCurrent } from './use-state-with-current'

// Discard resets the draft's task and then leaves in the same handler. The leave guard runs
// before React re-renders, so it has to see the reset value straight away.
it('reads a value set in the same tick, before the next render', () => {
	const { result } = renderHook(() => useStateWithCurrent<string | null>('task-a'))
	let seen: string | null = null
	act(() => {
		const [, set, current] = result.current
		set('task-b')
		seen = current()
		expect(result.current[0]).toBe('task-a')
	})
	expect(seen).toBe('task-b')
	expect(result.current[0]).toBe('task-b')
})
