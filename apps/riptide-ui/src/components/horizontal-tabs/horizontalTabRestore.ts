import { isSharedArtifactRoute } from '@/lib/auth-routing'

function hasAuthorizationCallbackParams(href: string): boolean {
	const search = href.slice(href.indexOf('?') + 1).split('#', 1)[0]
	if (!search || search === href) return false

	const params = new URLSearchParams(search)
	return params.has('code') || params.has('state') || params.has('error')
}

export function isAuthenticationRoute(href: string): boolean {
	return /^\/auth(?:[/?#]|$)/.test(href)
}

/**
 * Where the app goes when the tabs start: the selected tab's saved address, or null to stay where it
 * is. Sign-in and shared-artifact pages live outside the tabs, and restoring over or onto one loops.
 * Sign-in redirects back here once it is done; a shared-artifact page sends a signed-in viewer on to
 * the artifact's task. Either way the tabs start again and would restore the same page again.
 */
export function tabToRestore(savedHref: string, currentHref: string): string | null {
	if (savedHref === currentHref) return null
	if (isAuthenticationRoute(currentHref) || hasAuthorizationCallbackParams(currentHref)) return null
	if (isSharedArtifactRoute(savedHref)) return null
	return savedHref
}
