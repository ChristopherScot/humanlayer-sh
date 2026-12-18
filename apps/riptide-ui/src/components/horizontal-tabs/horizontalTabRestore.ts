import { hasAuthorizationCallbackParams, isAuthenticationRoute, providerModeForPath } from '@/lib/auth-routing'

function pathnameOf(href: string): string {
	return href.split(/[?#]/, 1)[0] || '/'
}

/** Pages the tabs don't run on: sign-in and its callback, and pages outside the signed-in app. */
function isOutsideTabs(href: string): boolean {
	return (
		providerModeForPath(pathnameOf(href)) !== 'authenticated' ||
		isAuthenticationRoute(href) ||
		hasAuthorizationCallbackParams(href)
	)
}

/**
 * The address to go to when the tabs start: the selected tab's saved one, or null to stay. The tabs
 * start again each time the app returns from a page outside them, so restoring onto or over one loops.
 */
export function hrefToRestore(saved: string, current: string): string | null {
	if (saved === current || isOutsideTabs(saved) || isOutsideTabs(current)) return null
	return saved
}
