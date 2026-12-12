import { useCallback, useRef, useState } from 'react'

/**
 * useState whose latest value can also be read synchronously. A handler that sets the state and
 * then runs code in the same tick, such as a navigation guard, reads the new value through
 * `current()`; the render value updates on the next render as usual.
 */
export function useStateWithCurrent<T>(initial: T): [value: T, set: (next: T) => void, current: () => T] {
	const [value, setValue] = useState(initial)
	const ref = useRef(initial)
	const set = useCallback((next: T) => {
		ref.current = next
		setValue(next)
	}, [])
	const current = useCallback(() => ref.current, [])
	return [value, set, current]
}
