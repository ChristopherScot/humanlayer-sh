import * as Schema from 'effect/Schema'

export const WorkOsAccessTokenClaims = Schema.Struct({
	iss: Schema.NonEmptyString,
	sub: Schema.NonEmptyString,
	sid: Schema.NonEmptyString,
	act: Schema.optionalKey(Schema.Struct({ sub: Schema.NonEmptyString })),
	org_id: Schema.optionalKey(Schema.String),
	internal_org_id: Schema.optionalKey(Schema.String),
	sign_in_email: Schema.optionalKey(Schema.String),
	sign_in_email_verified: Schema.optionalKey(Schema.Boolean),
	role: Schema.optionalKey(Schema.String),
	roles: Schema.optionalKey(Schema.mutable(Schema.Array(Schema.String))),
	permissions: Schema.optionalKey(Schema.mutable(Schema.Array(Schema.String))),
	entitlements: Schema.optionalKey(Schema.mutable(Schema.Array(Schema.String))),
	feature_flags: Schema.optionalKey(Schema.mutable(Schema.Array(Schema.String))),
})
export interface WorkOsAccessTokenClaims extends Schema.Schema.Type<typeof WorkOsAccessTokenClaims> {}

const decodeWorkOsAccessTokenClaims = Schema.decodeUnknownSync(WorkOsAccessTokenClaims)

export function isVerifiedEmailOnDomain(email: string | undefined, verified: boolean | undefined, domain: string) {
	if (!verified || !email) return false
	const parts = email.toLowerCase().split('@')
	return parts.length === 2 && Boolean(parts[0]) && parts[1] === domain.toLowerCase()
}

export function parseWorkOsAccessTokenClaims(input: unknown, requiredEmailDomain?: string): WorkOsAccessTokenClaims {
	const claims = decodeWorkOsAccessTokenClaims(input)
	if (
		requiredEmailDomain &&
		!isVerifiedEmailOnDomain(claims.sign_in_email, claims.sign_in_email_verified, requiredEmailDomain)
	) {
		throw new Error('Sign-in requires a verified email on the configured domain')
	}
	return claims
}
