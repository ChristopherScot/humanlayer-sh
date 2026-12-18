import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { openBrowser } from '@humanlayer/session-sdk-auth'
import { ORPCError } from '@orpc/client'
import { describe, expect, it, vi } from 'vitest'

import { cliAuthStatus, performDeviceAuth, refreshWorkOSToken, resolveWorkOSTokenWithDeps } from '../src/auth'
import { clearSession, loadSession, saveSession, withSessionLock, type WorkOSSession } from '../src/auth/storage'
import { pollForToken, requestDeviceCodes } from '../src/auth/workos-device-auth'

vi.mock('@humanlayer/session-sdk-auth', () => ({ openBrowser: vi.fn() }))
vi.mock('../src/auth/workos-device-auth', () => ({ requestDeviceCodes: vi.fn(), pollForToken: vi.fn() }))
const refresh = vi.hoisted(() => vi.fn())
const info = vi.hoisted(() => vi.fn())
vi.mock('../src/orpc/client', () => ({
	createUnauthenticatedApiORPCClient: () => ({ auth: { token: { refresh } } }),
	createApiORPCClient: () => ({ auth: { user: { info } } }),
}))

const envConfig = { apiOrigin: 'http://api.test', syncOrigin: 'http://sync.test', workosClientId: 'client_test' }

function accessToken(exp: number): string {
	return 'header.' + Buffer.from(JSON.stringify({ exp })).toString('base64url') + '.signature'
}

function session(overrides: Partial<WorkOSSession> = {}): WorkOSSession {
	return {
		access_token: accessToken(Math.floor(Date.now() / 1000) + 300),
		refresh_token: 'refresh-old',
		expires_at: Date.now() + 60 * 60 * 1000,
		user_id: 'user-1',
		organization_id: 'org-1',
		...overrides,
	}
}

it('opens only the requested device verification link, keeping the manual login fallback', async () => {
	const verification = 'https://example.test/device'
	const link = verification + '?user_code=EXAMPLE'
	vi.mocked(requestDeviceCodes).mockResolvedValue({
		verification_uri: verification,
		verification_uri_complete: link,
		device_code: 'private-device-code',
		user_code: 'EXAMPLE',
		interval: 1,
		expires_in: 60,
	})
	vi.mocked(pollForToken).mockResolvedValue({
		...session(),
		user: { id: 'user-1', email: 'user@example.test' },
		organization_id: 'org-1',
	})
	using output = vi.spyOn(console, 'log').mockImplementation(() => {})
	await performDeviceAuth(envConfig)
	expect(openBrowser).not.toHaveBeenCalled()
	await performDeviceAuth(envConfig, { openBrowser: true })
	expect(openBrowser).toHaveBeenCalledExactlyOnceWith(link)
	expect(output).toHaveBeenCalledWith(expect.stringContaining(link))
})

describe('resolveWorkOSToken', () => {
	it('returns a non-expired stored token', async () => {
		let saved: WorkOSSession | undefined
		const stored = session()
		const resolved = await resolveWorkOSTokenWithDeps('local', envConfig, {
			load: async () => stored,
			save: async (_env, value) => {
				saved = value
			},
			refresh: refreshWorkOSToken,
		})

		expect(resolved).toEqual(stored)
		expect(saved).toBeUndefined()
	})

	it('refreshes an expired JWT even when the legacy cache promises another hour', async () => {
		let saved: WorkOSSession | undefined
		const now = Math.floor(Date.now() / 1000)
		const stored = session({ access_token: accessToken(now - 60) })
		const fresh = accessToken(now + 300)
		const resolved = await resolveWorkOSTokenWithDeps('local', envConfig, {
			load: async () => stored,
			save: async (_env, value) => {
				saved = value
			},
			refresh: async (_apiOrigin, refreshToken, organizationId) => {
				expect(refreshToken).toBe('refresh-old')
				expect(organizationId).toBe('org-1')
				return { accessToken: fresh, refreshToken: 'refresh-new' }
			},
		})

		expect(resolved.access_token).toBe(fresh)
		expect(resolved.refresh_token).toBe('refresh-new')
		expect(saved?.access_token).toBe(fresh)
		expect(saved?.expires_at).toBe((now + 300) * 1000)
	})

	it('re-reads disk after a refresh race', async () => {
		const expired = session({ expires_at: Date.now() - 1000 })
		const rotated = session({ refresh_token: 'refresh-rotated' })
		let loads = 0
		const resolved = await resolveWorkOSTokenWithDeps('local', envConfig, {
			load: async () => (++loads === 1 ? expired : rotated),
			save: async () => undefined,
			refresh: async () => {
				throw new Error('already rotated')
			},
		})

		expect(resolved).toEqual(rotated)
	})

	it('throws clear login guidance for missing non-interactive creds', async () => {
		await expect(
			resolveWorkOSTokenWithDeps('local', envConfig, {
				load: async () => null,
				save: async () => undefined,
				refresh: refreshWorkOSToken,
			}),
		).rejects.toThrow('Run `humanlayer login` first')
	})
})

it('distinguishes missing credentials from refresh outages and verifies the API identity after recovery', async () => {
	const dir = await mkdtemp(join(tmpdir(), 'hl-cli-auth-status-'))
	vi.stubEnv('HUMANLAYER_RIPTIDE_HOME', dir)
	try {
		expect(await cliAuthStatus('local', envConfig)).toEqual({ status: 'sign_in_required' })
		const expired = session({ expires_at: Date.now() - 1000 })
		await saveSession('local', expired)
		refresh.mockRejectedValueOnce(new Error('offline'))
		expect(await cliAuthStatus('local', envConfig)).toEqual({ status: 'unavailable' })
		expect(await loadSession('local')).toEqual(expired)
		refresh.mockResolvedValueOnce({ accessToken: session().access_token, refreshToken: 'replacement' })
		info.mockResolvedValueOnce({ userId: 'user', organizationId: 'org', roles: ['member'] })
		expect(await cliAuthStatus('local', envConfig)).toEqual({
			status: 'signed_in',
			userId: 'user',
			organizationId: 'org',
		})
		expect((await loadSession('local'))?.refresh_token).toBe('replacement')
		info.mockRejectedValueOnce(new ORPCError('UNAUTHORIZED'))
		expect(await cliAuthStatus('local', envConfig)).toEqual({ status: 'sign_in_required' })
	} finally {
		vi.unstubAllEnvs()
		await rm(dir, { force: true, recursive: true })
	}
})

it('orders logout after an in-flight credential rotation', async () => {
	const dir = await mkdtemp(join(tmpdir(), 'hl-cli-refresh-'))
	vi.stubEnv('HUMANLAYER_RIPTIDE_HOME', dir)
	try {
		await saveSession('local', session())
		const acquired = Promise.withResolvers<void>()
		const finish = Promise.withResolvers<void>()
		const rotating = withSessionLock('local', async (save) => {
			acquired.resolve()
			await finish.promise
			await save(session({ refresh_token: 'rotated' }))
		})
		await acquired.promise
		const logout = clearSession('local')
		finish.resolve()
		await Promise.all([rotating, logout])
		expect(await loadSession('local')).toBeNull()
	} finally {
		vi.unstubAllEnvs()
		await rm(dir, { force: true, recursive: true })
	}
})

it('preserves action errors and converts other rejection reasons to errors', async () => {
	const dir = await mkdtemp(join(tmpdir(), 'hl-cli-lock-error-'))
	vi.stubEnv('HUMANLAYER_RIPTIDE_HOME', dir)
	try {
		const failure = new Error('Run `humanlayer login` to sign in')
		await expect(
			withSessionLock('local', async () => {
				throw failure
			}),
		).rejects.toBe(failure)
		await expect(withSessionLock('local', () => Promise.reject('refresh failed'))).rejects.toEqual(
			new Error('refresh failed'),
		)
	} finally {
		vi.unstubAllEnvs()
		await rm(dir, { force: true, recursive: true })
	}
})
