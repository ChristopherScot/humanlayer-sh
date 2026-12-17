import {
	type AuthInfo,
	ensureFileAuthStore,
	getDefaultAgentLayerAuthPath,
	type OAuthAuthInfo,
} from '@humanlayer/agentlayer-provider-auth'
import { CodexAuthStore, CodexAuthStoreError, CodexTokenData } from '@humanlayer/fold-codex'
import { Config, Effect, Layer, Option } from 'effect'

/**
 * The ChatGPT login as fold's CodexAuthStore reads it, or none when `auth` is not a refreshable
 * OAuth login.
 */
export function codexTokenFromAuth(auth: AuthInfo | undefined): CodexTokenData | undefined {
	if (auth?.kind !== 'oauth' || !auth.refreshToken || auth.expiresAt === undefined) return undefined
	const token = {
		type: 'oauth' as const,
		access: auth.accessToken,
		refresh: auth.refreshToken,
		expires: auth.expiresAt,
	}
	if (auth.accountId === undefined) return new CodexTokenData(token)
	return new CodexTokenData({ ...token, accountId: auth.accountId })
}

/** `token` as the AgentLayer login, keeping what the previous login had that a token does not carry. */
function authFromCodexToken(token: CodexTokenData, previous: AuthInfo | undefined): OAuthAuthInfo {
	const auth: OAuthAuthInfo = previous?.kind === 'oauth' ? { ...previous } : { kind: 'oauth', accessToken: '' }
	auth.accessToken = token.access
	auth.refreshToken = token.refresh
	auth.expiresAt = token.expires
	if (token.accountId !== undefined) auth.accountId = token.accountId
	return auth
}

/**
 * fold's CodexAuthStore over the login file CodeLayer sessions read and refresh. OpenAI accepts each
 * refresh token once, so the daemon keeps one copy of the login: whichever side refreshes it saves
 * the new token where the other reads it. AGENTLAYER_AUTH_PATH moves the file, as it does for sessions.
 */
export const layerSessionCodexAuthStore = Layer.effect(
	CodexAuthStore,
	Effect.gen(function* () {
		const configuredPath = yield* Config.option(Config.String('AGENTLAYER_AUTH_PATH'))
		const path = Option.getOrElse(configuredPath, getDefaultAgentLayerAuthPath)
		const store = yield* Effect.promise(() => ensureFileAuthStore({ filePath: path }))
		const fail = (reason: 'ReadFailed' | 'WriteFailed', message: string) => (cause: unknown) =>
			new CodexAuthStoreError({ reason, message, cause })

		const read = Effect.tryPromise({
			try: () => store.get('codex'),
			catch: fail('ReadFailed', `Failed to read the auth store at ${path}`),
		})
		return CodexAuthStore.of({
			path,
			load: read.pipe(
				Effect.map((auth) => Option.fromNullishOr(codexTokenFromAuth(auth))),
				Effect.catchTag('CodexAuthStoreError', (error) =>
					Effect.logWarning(`${error.message}; treating it as holding no credentials`, error.cause).pipe(
						Effect.as(Option.none()),
					),
				),
			),
			save: (token) =>
				read.pipe(
					Effect.flatMap((previous) =>
						Effect.tryPromise({
							try: () => store.set('codex', authFromCodexToken(token, previous)),
							catch: fail('WriteFailed', `Failed to write the auth store at ${path}`),
						}),
					),
					Effect.as(token),
				),
			clear: Effect.tryPromise({
				try: () => store.delete('codex'),
				catch: fail('WriteFailed', `Failed to write the auth store at ${path}`),
			}),
		})
	}),
)
