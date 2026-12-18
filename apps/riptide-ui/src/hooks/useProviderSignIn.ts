import { useEffect, useRef, useState } from 'react'

import type {
	ProviderSignInHost,
	ProviderSignInProvider,
	ProviderSignInRequest,
} from '@/components/provider-sign-in/ProviderSignInCard'
import { type ProviderLoginRow, useProviderLogin } from '@/hooks/useProviderLogin'

function toProviderSignInRequest(
	row: ProviderLoginRow | undefined,
	host: ProviderSignInHost,
	cancellingId: string | undefined,
): ProviderSignInRequest | null {
	const requestIsStranded = row?.status === 'requested' && host.state !== 'ready' && row.id !== cancellingId
	if (!row || requestIsStranded) return null
	return {
		id: row.id,
		status: row.status,
		url: row.url,
		userCode: row.user_code,
		submittedCode: row.submitted_code,
		error: row.error,
		accountLabel: row.account_label,
	}
}

function useOnSignedIn(request: ProviderSignInRequest | null, onSignedIn: (() => void) | undefined) {
	const pending = useRef<string | null>(null)
	useEffect(() => {
		const previous = pending.current
		pending.current = isSignInActive(request) && request ? request.id : null
		if (request?.status === 'succeeded' && previous === request.id) onSignedIn?.()
	}, [request, onSignedIn])
}

export function isSignInActive(request: ProviderSignInRequest | null): boolean {
	return request?.status === 'requested' || request?.status === 'awaiting_approval'
}

/** The latest sign-in for one provider on one host; `onSignedIn` fires when one started while mounted succeeds. */
export function useProviderSignIn(hostId: string | null, provider: ProviderSignInProvider, onSignedIn?: () => void) {
	const { host, latest, start, cancel, submitCode, isStarting } = useProviderLogin(hostId)
	// A disconnect can briefly hide the row after cancel. Keep the original deadline
	// until sync supplies its outcome or a newer request for this host and provider.
	const [cancelling, setCancelling] = useState<ProviderLoginRow>()
	const pending = cancelling?.host_id === hostId && cancelling.provider === provider ? cancelling : undefined
	const synced = latest.get(provider)
	const row =
		pending && (!synced || (synced.id !== pending.id && synced.created_at < pending.created_at)) ? pending : synced
	const current = toProviderSignInRequest(row, host, pending?.id)
	// The daemon may be offline when approval expires and never publish a terminal status.
	const deadline = isSignInActive(current) && row?.expires_at ? Number(row.expires_at) : null
	const [now, setNow] = useState(Date.now)
	useEffect(() => {
		if (deadline === null || deadline <= now) return
		const timer = setTimeout(() => setNow(Date.now()), Math.max(0, deadline - Date.now()))
		return () => clearTimeout(timer)
	}, [deadline, now])
	const request = deadline !== null && deadline <= now ? null : current
	useEffect(() => {
		if (cancelling && (request?.id !== cancelling.id || !isSignInActive(request))) setCancelling(undefined)
	}, [cancelling, request])
	useOnSignedIn(request, onSignedIn)
	return {
		host,
		request,
		updatedAt: row?.updated_at,
		start: () => start(provider),
		cancel: (id: string) => {
			if (row?.id === id && isSignInActive(request)) setCancelling(row)
			cancel(id)
		},
		submitCode,
		isStarting,
	}
}
