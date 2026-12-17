import { mkdir, readFile, rm } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'

import * as NodeFileSystem from '@effect/platform-node/NodeFileSystem'
import * as NodePath from '@effect/platform-node/NodePath'
import { ProperLockfile, ProperLockfileLive } from '@humanlayer/effect-proper-lockfile'
import { decodeJwtPayload, writeJsonFileAtomic } from '@humanlayer/session-sdk-base'
import { Data, Effect } from 'effect'

import type { EnvironmentName } from '../lib/macros'
import { selfHostedBuild } from '../lib/self-hosted'

function credentialsDir(): string {
	return process.env.HUMANLAYER_RIPTIDE_HOME ?? join(homedir(), '.humanlayer', 'riptide')
}

function sessionFile(env: EnvironmentName): string {
	return join(credentialsDir(), `workos-session-${selfHostedBuild?.sessionScope ?? env}.json`)
}

export interface WorkOSSession {
	access_token: string
	refresh_token: string
	expires_at: number // Unix timestamp in milliseconds
	user_id: string
	organization_id: string
}

/** The action run under the session lock threw. Unwrapped again before it reaches the caller. */
class SessionLockActionError extends Data.TaggedError('SessionLockActionError')<{ readonly cause: unknown }> {}

export async function withSessionLock<T>(
	env: EnvironmentName,
	action: (save: (session: WorkOSSession) => Promise<void>) => Promise<T>,
): Promise<T> {
	const path = sessionFile(env)
	await mkdir(credentialsDir(), { recursive: true, mode: 0o700 })
	return Effect.runPromise(
		Effect.gen(function* () {
			const locks = yield* ProperLockfile
			return yield* locks.withLock(
				{ path, realPath: false, retries: 150, retryDelay: '100 millis' },
				Effect.tryPromise({
					try: () => action((session) => writeJsonFileAtomic(path, session)),
					catch: (cause) => new SessionLockActionError({ cause }),
				}),
			)
		}).pipe(
			Effect.provide(ProperLockfileLive),
			Effect.provide(NodeFileSystem.layer),
			Effect.provide(NodePath.layer),
		),
	).catch((error: unknown) => {
		// Callers show the action's own error, such as "run humanlayer login".
		if (!(error instanceof SessionLockActionError)) throw error
		throw error.cause instanceof Error ? error.cause : new Error(String(error.cause))
	})
}

export function saveSession(env: EnvironmentName, session: WorkOSSession): Promise<void> {
	return withSessionLock(env, (save) => save(session))
}

export async function loadSession(env: EnvironmentName): Promise<WorkOSSession | null> {
	try {
		const data = JSON.parse(await readFile(sessionFile(env), 'utf8')) as unknown
		if (
			data !== null &&
			typeof data === 'object' &&
			'access_token' in data &&
			typeof (data as Record<string, unknown>).access_token === 'string' &&
			'refresh_token' in data &&
			typeof (data as Record<string, unknown>).refresh_token === 'string' &&
			'expires_at' in data &&
			typeof (data as Record<string, unknown>).expires_at === 'number'
		) {
			return data as WorkOSSession
		}
	} catch (error) {
		// A missing or corrupt session needs a new sign-in. An I/O failure can't establish that.
		if (!(error instanceof SyntaxError) && (error as NodeJS.ErrnoException).code !== 'ENOENT')
			throw new Error('Could not read the saved session. Check file access and try again.', { cause: error })
	}
	return null
}

export async function clearSession(env: EnvironmentName): Promise<void> {
	await withSessionLock(env, () => rm(sessionFile(env), { force: true }))
}

/** The exp claim schedules refresh; the server validates the token on each request. */
export function accessTokenExpiresAt(token: string): number {
	const { exp } = decodeJwtPayload(token)
	if (typeof exp !== 'number' || !Number.isSafeInteger(exp) || exp <= 0) {
		throw new Error('WorkOS access token is missing a valid expiration')
	}
	return exp * 1000
}

export function isSessionExpired(session: WorkOSSession): boolean {
	try {
		// Older CLI versions persisted a one-hour estimate even for five-minute JWTs.
		const expiresAt = Math.min(session.expires_at, accessTokenExpiresAt(session.access_token))
		return Date.now() >= expiresAt - 30_000
	} catch {
		return true
	}
}
