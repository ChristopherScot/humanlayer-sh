import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'

import { agentPanelStatus } from '@/components/onboarding/agent-setup/agent-status'
import type { AgentCheck } from '@/components/onboarding/agent-setup/useAgentProbes'
import { useAgentConnectionsStore } from '@/hooks/stores/agentConnectionsStore'
import { useInAppSignInProvider } from '@/hooks/useInAppSignIn'
import { isSignInActive, useProviderSignIn } from '@/hooks/useProviderSignIn'
import { checkLocalAgentSignIn } from '@/integrations/tauri/claude-diagnostics'
import { selfHostedMacBuild } from '@/lib/config'

export function useLocalAgentSignIn(localHostId: string | null, probe: AgentCheck) {
	const { agent, connection, isChecking, checkFailed, check } = probe
	const [terminalOpen, setTerminalOpen] = useState(false)
	const preferredPath = useAgentConnectionsStore((state) =>
		agent === 'claude' ? state.lastVerifiedClaudePath : null,
	)
	const readCredentials = selfHostedMacBuild && !connection && !isChecking && !checkFailed
	const auth = useQuery({
		queryKey: ['local-agent-sign-in', agent, preferredPath],
		queryFn: () => checkLocalAgentSignIn(agent, preferredPath),
		enabled: readCredentials,
		networkMode: 'always',
		retry: false,
		refetchOnWindowFocus: false,
		refetchOnReconnect: false,
		gcTime: 0,
	})
	const credentials = readCredentials ? auth.data : undefined
	const { isReady, failure: probeFailure } = agentPanelStatus(connection, isChecking)
	const needsLogin = credentials?.status === 'sign_in_required'
	const failure = needsLogin ? { reason: 'authentication_required' as const, details: '' } : probeFailure
	const executablePath = needsLogin ? credentials.path : (connection?.path ?? null)
	const provider = useInAppSignInProvider(agent)
	const inApp = selfHostedMacBuild && provider && (!failure || failure.reason === 'authentication_required')
	const signIn = useProviderSignIn(
		inApp ? localHostId : null,
		agent,
		terminalOpen ? undefined : () => check(executablePath),
	)
	const { request, updatedAt } = signIn
	// Observe pending approval across host reconnects. A delayed sync must never
	// replace a terminal login already in progress on this Mac.
	const active = inApp && !terminalOpen && (signIn.isStarting || isSignInActive(request))
	// A login in the terminal doesn't update the last browser request.
	const signedInAt =
		connection?.status === 'ready'
			? connection.checkedAt
			: credentials?.status === 'signed_in'
				? auth.dataUpdatedAt
				: null
	const superseded = signedInAt !== null && updatedAt !== undefined && signedInAt >= updatedAt
	const showMessages = inApp && !terminalOpen && (active || (request?.error && !superseded))

	const onRepair = (path: string | null) => {
		// A browser request can arrive late, while a local sign-in is already running.
		if (terminalOpen) signIn.supersede()
		check(path)
	}
	return {
		...probe,
		localHostId,
		terminalOpen,
		onTerminalOpenChange: selfHostedMacBuild ? setTerminalOpen : undefined,
		onRepair,
		isReady,
		failure,
		executablePath,
		provider,
		inApp: !!inApp,
		signIn,
		active: !!active,
		hasWorkingSignIn: signedInAt !== null,
		showMessages: !!showMessages,
		readingCredentials: readCredentials && auth.isFetching,
		credentials: credentials?.status,
	}
}
