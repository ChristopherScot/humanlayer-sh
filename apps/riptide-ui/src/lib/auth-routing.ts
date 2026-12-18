const SHARED_ARTIFACT_ROUTE_PREFIX = '/shared/artifacts/'

export function isSharedArtifactRoute(pathname: string): boolean {
	return pathname.startsWith(SHARED_ARTIFACT_ROUTE_PREFIX)
}

export function isPublicBrowserRoute(pathname: string): boolean {
	return pathname === '/auth/signin' || pathname === '/auth/signout' || isSharedArtifactRoute(pathname)
}

export function providerModeForPath(pathname: string): 'shared' | 'authenticated' {
	return isSharedArtifactRoute(pathname) ? 'shared' : 'authenticated'
}

export function authenticatedArtifactDestination(taskId: string, artifactId: string) {
	return {
		to: '/tasks/$taskId' as const,
		params: { taskId },
		search: { artifactId },
		replace: true,
	}
}

/** Sign-in and sign-out pages and anything under them. */
export function isAuthenticationRoute(href: string): boolean {
	return /^\/auth(?:[/?#]|$)/.test(href)
}

/** Whether an address carries a sign-in callback's result, which only sign-in should handle. */
export function hasAuthorizationCallbackParams(href: string): boolean {
	const search = href.slice(href.indexOf('?') + 1).split('#', 1)[0]
	if (!search || search === href) return false

	const params = new URLSearchParams(search)
	return params.has('code') || params.has('state') || params.has('error')
}
