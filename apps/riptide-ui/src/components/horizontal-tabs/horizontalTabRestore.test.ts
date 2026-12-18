import { describe, expect, test } from 'vitest'

import { hrefToRestore } from './horizontalTabRestore'

const SHARED_ARTIFACT = '/shared/artifacts/artifact-a?key=share-key'

describe('hrefToRestore', () => {
	test('restores the saved tab when the app starts somewhere else', () => {
		expect(hrefToRestore('/tasks/task-a', '/')).toBe('/tasks/task-a')
	})

	test('stays put when the app is already on the saved tab', () => {
		expect(hrefToRestore('/tasks/task-a', '/tasks/task-a')).toBeNull()
	})

	test('does not restore over sign-in or its callback', () => {
		expect(hrefToRestore('/tasks/task-a', '/auth/signin')).toBeNull()
		expect(hrefToRestore('/tasks/task-a', '/?code=code-a&state=state-a')).toBeNull()
	})

	test('does not return to a sign-in callback saved in the tab', () => {
		expect(hrefToRestore('/callback?code=code-a&state=state-a', '/tasks/task-a?artifactId=artifact-a')).toBeNull()
	})

	test('stays on the task a shared-artifact page sent a signed-in viewer to', () => {
		expect(hrefToRestore(SHARED_ARTIFACT, '/tasks/task-a?artifactId=artifact-a')).toBeNull()
	})

	test('does not reopen a shared-artifact page saved in a tab when the app starts', () => {
		expect(hrefToRestore(SHARED_ARTIFACT, '/')).toBeNull()
		expect(hrefToRestore('/shared/artifacts/artifact-a', '/')).toBeNull()
	})
})
