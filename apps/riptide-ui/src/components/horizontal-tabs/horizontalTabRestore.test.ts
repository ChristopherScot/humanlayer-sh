import { describe, expect, test } from 'vitest'

import { tabToRestore } from './horizontalTabRestore'

const SHARED_ARTIFACT = '/shared/artifacts/artifact-a?key=share-key'

describe('tabToRestore', () => {
	test('restores the saved tab when the app starts somewhere else', () => {
		expect(tabToRestore('/tasks/task-a', '/')).toBe('/tasks/task-a')
	})

	test('stays put when the app is already on the saved tab', () => {
		expect(tabToRestore('/tasks/task-a', '/tasks/task-a')).toBeNull()
	})

	test('does not restore over sign-in or its callback', () => {
		expect(tabToRestore('/tasks/task-a', '/auth/signin')).toBeNull()
		expect(tabToRestore('/tasks/task-a', '/?code=code-a&state=state-a')).toBeNull()
	})

	test('stays on the task a shared-artifact page sent a signed-in viewer to', () => {
		expect(tabToRestore(SHARED_ARTIFACT, '/tasks/task-a?artifactId=artifact-a')).toBeNull()
	})

	test('does not reopen a shared-artifact page saved in a tab when the app starts', () => {
		expect(tabToRestore(SHARED_ARTIFACT, '/')).toBeNull()
	})
})
