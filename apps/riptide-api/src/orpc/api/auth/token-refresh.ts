import { isVerifiedEmailOnDomain } from '@humanlayer/schemas/effect/workos-access-token'

import logger from '../../../logger'
import { apiBasePublic } from '../../base'

export const refreshTokenProcedure = apiBasePublic.auth.token.refresh.handler(async ({ input, context, errors }) => {
	const { services } = context

	const result = await services.workos.userManagement
		.authenticateWithRefreshToken({
			clientId: services.workos.config.clientId,
			refreshToken: input.refreshToken,
			organizationId: input.organizationId,
		})
		.catch((error) => {
			logger.error(error)
			throw errors.BAD_REQUEST({ data: { message: 'Failed to refresh token' } })
		})

	const domain = process.env.WORKOS_REQUIRED_EMAIL_DOMAIN
	if (domain && !isVerifiedEmailOnDomain(result.user.email, result.user.emailVerified, domain)) {
		throw errors.FORBIDDEN({ message: `Sign-in requires a verified @${domain} email address` })
	}
	return {
		accessToken: result.accessToken,
		refreshToken: result.refreshToken,
	}
})
