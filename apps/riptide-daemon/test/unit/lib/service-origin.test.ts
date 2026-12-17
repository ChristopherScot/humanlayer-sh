import { describe, expect, test } from 'vitest'

import { resolveServiceOrigin } from '../../../src/lib/macros/service-origin'

const BUILT_IN = 'https://api.built-in.test'

describe('resolveServiceOrigin', () => {
	test('uses the built-in origin when the variable is unset', () => {
		expect(resolveServiceOrigin('RIPTIDE_API_ORIGIN', undefined, BUILT_IN)).toEqual({
			origin: BUILT_IN,
			override: null,
		})
	})

	test('treats an empty variable as unset instead of blanking the built-in origin', () => {
		expect(resolveServiceOrigin('RIPTIDE_API_ORIGIN', '', BUILT_IN)).toEqual({ origin: BUILT_IN, override: null })
	})

	test('uses a different value and reports it as an override', () => {
		expect(resolveServiceOrigin('RIPTIDE_API_ORIGIN', 'https://api.other.test', BUILT_IN)).toEqual({
			origin: 'https://api.other.test',
			override: { variable: 'RIPTIDE_API_ORIGIN', origin: 'https://api.other.test', builtIn: BUILT_IN },
		})
	})

	test('does not report a value when there is no built-in origin to override', () => {
		expect(resolveServiceOrigin('RIPTIDE_API_ORIGIN', 'https://api.other.test', undefined)).toEqual({
			origin: 'https://api.other.test',
			override: null,
		})
	})

	test('does not report a value that matches the built-in origin', () => {
		expect(resolveServiceOrigin('RIPTIDE_API_ORIGIN', BUILT_IN, BUILT_IN)).toEqual({
			origin: BUILT_IN,
			override: null,
		})
	})
})
