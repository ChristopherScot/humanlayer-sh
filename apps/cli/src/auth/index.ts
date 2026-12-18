import { openBrowser } from '@humanlayer/session-sdk-auth'
import { ORPCError } from '@orpc/client'

import type { EnvironmentConfig, EnvironmentName } from '../lib/macros'
import { createApiORPCClient, createUnauthenticatedApiORPCClient } from '../orpc/client'
import {
	accessTokenExpiresAt,
	withSessionLock,
	isSessionExpired,
	loadSession,
	type saveSession,
	type WorkOSSession,
} from './storage'
import { pollForToken, requestDeviceCodes } from './workos-device-auth'

interface ResolveWorkOSTokenDeps {
	load: typeof loadSession
	save: typeof saveSession
	refresh: typeof refreshWorkOSToken
}

class SignInRequired extends Error {
	constructor() {
		super('Not logged in. Run `humanlayer login` first, or pass --token.')
	}
}

/** The desktop app checks the CLI's API identity without reading its tokens or parsing error messages. */
export async function cliAuthStatus(envName: EnvironmentName, envConfig: EnvironmentConfig) {
	try {
		const session = await resolveWorkOSToken(envName, envConfig)
		const client = createApiORPCClient(envConfig.apiOrigin, session.access_token)
		const { userId, organizationId } = await client.auth.user.info({})
		return { status: 'signed_in', userId, organizationId } as const
	} catch (error) {
		if (error instanceof SignInRequired || (error instanceof ORPCError && error.status === 401))
			return { status: 'sign_in_required' } as const
		return { status: 'unavailable' } as const
	}
}

/**
 * Resolve a WorkOS access token for API calls.
 * Priority: stored session → refresh expired session → error.
 * Run `humanlayer login` to create a stored session via device auth.
 */
export async function resolveWorkOSToken(
	envName: EnvironmentName,
	envConfig: EnvironmentConfig,
): Promise<WorkOSSession> {
	const cached = await loadSession(envName)
	if (cached && !isSessionExpired(cached)) return cached
	// Refresh tokens rotate. Re-read under the lock so parallel CLI processes reuse the winner.
	return withSessionLock(envName, (save) =>
		resolveWorkOSTokenWithDeps(envName, envConfig, {
			load: loadSession,
			save: (_env, session) => save(session),
			refresh: refreshWorkOSToken,
		}),
	)
}

export async function resolveWorkOSTokenWithDeps(
	envName: EnvironmentName,
	envConfig: EnvironmentConfig,
	deps: ResolveWorkOSTokenDeps,
): Promise<WorkOSSession> {
	// 1. Try stored session
	let stored = await deps.load(envName)
	if (stored && !isSessionExpired(stored)) {
		return stored
	}

	// 2. If stored but expired, attempt refresh
	if (stored?.refresh_token) {
		try {
			const refreshed = await deps.refresh(
				envConfig.apiOrigin,
				stored.refresh_token,
				stored.organization_id || undefined,
			)
			const session: WorkOSSession = {
				access_token: refreshed.accessToken,
				refresh_token: refreshed.refreshToken,
				expires_at: accessTokenExpiresAt(refreshed.accessToken),
				user_id: stored.user_id,
				organization_id: stored.organization_id,
			}
			await deps.save(envName, session)
			return session
		} catch (error) {
			stored = await deps.load(envName)
			if (stored && !isSessionExpired(stored)) return stored
			if (error instanceof ORPCError && error.status === 401) throw new SignInRequired()
			throw new Error('Could not refresh the saved session. Retry or run `humanlayer login` to sign in again.', {
				cause: error,
			})
		}
	}

	throw new SignInRequired()
}

export async function refreshWorkOSToken(apiOrigin: string, refreshToken: string, organizationId?: string) {
	const apiClient = createUnauthenticatedApiORPCClient(apiOrigin)
	return apiClient.auth.token.refresh({ refreshToken, organizationId })
}

/**
 * Run the interactive WorkOS device authorization flow.
 * WorkOS shows an org picker in the browser for multi-org users.
 */
export async function performDeviceAuth(
	envConfig: EnvironmentConfig,
	options: { openBrowser?: boolean } = {},
): Promise<WorkOSSession> {
	const codes = await requestDeviceCodes(envConfig.workosClientId)

	const launch = options.openBrowser && codes.verification_uri_complete.startsWith('https://')
	if (launch) openBrowser(codes.verification_uri_complete)
	console.log()
	console.log(launch ? '  If the browser does not open, use this link' : '  Open this link to sign in')
	console.log()
	console.log(`    ${codes.verification_uri_complete}`)
	console.log()
	console.log(`  Or visit ${codes.verification_uri} and enter code: ${codes.user_code}`)
	console.log()
	console.log('  Waiting for authentication...')

	const result = await pollForToken(envConfig.workosClientId, codes.device_code, codes.interval)

	const session: WorkOSSession = {
		access_token: result.access_token,
		refresh_token: result.refresh_token,
		expires_at: accessTokenExpiresAt(result.access_token),
		user_id: result.user.id,
		organization_id: result.organization_id,
	}

	console.log(`  Authenticated as ${result.user.email}`)
	console.log()

	return session
}
