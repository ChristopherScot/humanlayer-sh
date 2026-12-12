import { afterEach, describe, expect, it } from 'vitest'

import { createWorkOSResourceState } from '../lib/manifest'
import {
	inspectWorkOSResources,
	reconcileWorkOSResources,
	removeWorkOSResources,
	WorkOSResourcesClient,
} from '../lib/workos-resources'
import { createFakeWorkOSServer } from './fixtures/workos-server'

const cleanup: Array<() => void | Promise<void>> = []
afterEach(async () => {
	for (const dispose of cleanup.splice(0).reverse()) await dispose()
})

function clientFor(server: ReturnType<typeof createFakeWorkOSServer>) {
	return new WorkOSResourcesClient({ apiKey: 'sandbox-key', baseUrl: server.baseUrl, fetch: server.fetch })
}

describe('WorkOS AuthKit resource lifecycle', () => {
	it('generates exact stack resources and paginates list responses', async () => {
		const server = createFakeWorkOSServer({ pageSize: 1 })
		cleanup.push(server.stop)
		server.insert('redirectUri', 'https://unrelated.localhost/auth/callback')
		const client = clientFor(server)
		const state = await reconcileWorkOSResources(client, 'auth-a', createWorkOSResourceState('auth-a'))

		expect(state).toMatchObject({
			callbackUri: 'https://cloud.auth-a.localhost/auth/callback',
			corsOrigin: 'https://cloud.auth-a.localhost',
			appRedirectUri: 'https://app.auth-a.localhost',
			appCorsOrigin: 'https://app.auth-a.localhost',
			status: 'healthy',
		})
		expect(await client.list('redirectUri')).toHaveLength(3)
		expect(server.requests.filter(({ path }) => path.includes('after=1'))).not.toHaveLength(0)
	})

	it('reuses persisted and exact pre-existing IDs, detects duplicates, and recovers partial creation', async () => {
		const server = createFakeWorkOSServer()
		cleanup.push(server.stop)
		const client = clientFor(server)
		const initial = await reconcileWorkOSResources(client, 'auth-a', createWorkOSResourceState('auth-a'))
		const repeated = await reconcileWorkOSResources(client, 'auth-a', initial)
		expect(repeated.status).toBe('healthy')
		expect(server.resources.redirectUri).toHaveLength(2)
		expect(server.resources.corsOrigin).toHaveLength(2)
		expect(repeated.redirectUri?.source).toBe('created')

		const retained = createWorkOSResourceState('retained')
		const retainedRedirect = server.insert('redirectUri', retained.callbackUri)
		const retainedCors = server.insert('corsOrigin', retained.corsOrigin)
		server.insert('redirectUri', retained.appRedirectUri)
		server.insert('corsOrigin', retained.appCorsOrigin)
		const reused = await reconcileWorkOSResources(client, 'retained', retained)
		expect(reused).toMatchObject({
			status: 'healthy',
			redirectUri: { id: retainedRedirect.id, source: 'reused' },
			corsOriginResource: { id: retainedCors.id, source: 'reused' },
		})

		server.insert('corsOrigin', initial.corsOrigin)
		expect((await inspectWorkOSResources(client, 'auth-a', repeated)).status).toBe('duplicate')

		const failingServer = createFakeWorkOSServer({ failCreateKind: 'corsOrigin' })
		cleanup.push(failingServer.stop)
		const partial = await reconcileWorkOSResources(
			clientFor(failingServer),
			'partial',
			createWorkOSResourceState('partial'),
		)
		expect(partial.status).toBe('partial')
		expect(partial.redirectUri).toBeDefined()
		expect(partial.corsOriginResource).toBeUndefined()
	})

	it('removes only the created IDs across pages, preserving reused, replacement and other stack entries', async () => {
		const server = createFakeWorkOSServer({ pageSize: 1 })
		cleanup.push(server.stop)
		const client = clientFor(server)
		const authB = await reconcileWorkOSResources(client, 'auth-b', createWorkOSResourceState('auth-b'))
		const state = createWorkOSResourceState('auth-a')
		const reused = server.insert('corsOrigin', state.corsOrigin)
		const authA = await reconcileWorkOSResources(client, 'auth-a', state)
		const replacement = server.resources.redirectUri.find((item) => item.value === state.appRedirectUri)!
		replacement.id = 'replacement'

		await removeWorkOSResources(client, 'auth-a', authA)
		expect(server.resources.corsOrigin).toContain(reused)
		expect(server.resources.redirectUri).toContain(replacement)
		expect(server.requests.filter((request) => request.method === 'DELETE').map(({ path }) => path)).toEqual([
			`/authkit/redirect_uris/${authA.redirectUri?.id}`,
			`/authkit/cors_origins/${authA.appCorsOriginResource?.id}`,
		])
		expect(await inspectWorkOSResources(client, 'auth-b', authB)).toMatchObject({ status: 'healthy' })
	})

	it('protects default redirects, changed values, stale fingerprints and legacy records', async () => {
		const server = createFakeWorkOSServer()
		const client = clientFor(server)
		const state = await reconcileWorkOSResources(client, 'alpha', createWorkOSResourceState('alpha'))
		server.resources.redirectUri[0]!.default = true
		server.resources.corsOrigin[0]!.value = 'https://elsewhere.localhost'
		state.appRedirectUriResource!.ownershipFingerprint = 'stale'
		Reflect.deleteProperty(state.appCorsOriginResource!, 'source')
		await removeWorkOSResources(client, 'alpha', state)
		expect(server.requests.some(({ method }) => method === 'DELETE')).toBe(false)
	})

	it('requires an explicit non-default redirect flag, but no such flag for CORS', async () => {
		const server = createFakeWorkOSServer()
		const client = clientFor(server)
		const state = await reconcileWorkOSResources(client, 'alpha', createWorkOSResourceState('alpha'))
		delete server.resources.redirectUri[0]!.default
		await removeWorkOSResources(client, 'alpha', state)
		expect(server.resources.redirectUri.map((item) => item.value)).toEqual([state.callbackUri])
		expect(server.resources.corsOrigin).toEqual([])
	})
})
