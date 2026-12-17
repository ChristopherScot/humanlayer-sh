import { useQuery } from '@tanstack/react-query'
import { type ReactNode, useState } from 'react'

import { AGENT_LABELS, agentPanelStatus } from '@/components/onboarding/agent-setup/agent-status'
import { AgentFailureDetails } from '@/components/onboarding/agent-setup/AgentFailureDetails'
import { ProviderSignInAction, ProviderSignInMessages } from '@/components/provider-sign-in/ProviderSignInCard'
import { type AgentConnection, useAgentConnectionsStore } from '@/hooks/stores/agentConnectionsStore'
import { useInAppSignInProvider } from '@/hooks/useInAppSignIn'
import { isSignInActive, useProviderSignIn } from '@/hooks/useProviderSignIn'
import type { CodingAgent } from '@/integrations/desktop/diagnostics'
import { openExternalUrl } from '@/integrations/desktop/external-url'
import { checkLocalAgentSignIn } from '@/integrations/tauri/claude-diagnostics'
import { selfHostedMacBuild } from '@/lib/config'

import { CheckButton } from './CheckButton'
import { SignInAgentRow, SignInRowActions, SignInRowDetail } from './SignInHost'
import { WiredLocalAgentStatus } from './WiredLocalAgentStatus'
import { WiredProviderSignInCells } from './WiredProviderSignInCells'

export function WiredLocalAgentRow({
	agent,
	localHostId,
	online,
	connection,
	isChecking,
	checkFailed,
	onCheck,
	children,
}: {
	agent: CodingAgent
	localHostId: string | null
	online: boolean
	connection: AgentConnection | undefined
	isChecking: boolean
	checkFailed: boolean
	onCheck: (path: string | null) => void
	children?: ReactNode
}) {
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
		terminalOpen ? undefined : () => onCheck(executablePath),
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
	const recheck = () => onCheck(selfHostedMacBuild ? null : (connection?.path ?? null))
	return (
		<SignInAgentRow name={AGENT_LABELS[agent]}>
			<WiredLocalAgentStatus
				agent={agent}
				connection={connection}
				isChecking={isChecking}
				checkFailed={checkFailed}
				signingIn={!!active || (terminalOpen && failure?.reason === 'authentication_required')}
				readingCredentials={readCredentials && auth.isFetching}
				credentials={credentials?.status}
			/>
			{!selfHostedMacBuild && isReady && provider && localHostId ? (
				<WiredProviderSignInCells hostId={localHostId} provider={provider} isColocated onSignedIn={recheck} />
			) : (
				<SignInRowActions>
					{!active && !terminalOpen && (selfHostedMacBuild || !isReady) && (
						<CheckButton isChecking={isChecking} primary={!inApp && !isReady && !failure} onClick={recheck}>
							{isChecking ? 'Checking…' : 'Check'} <span className="sr-only">{AGENT_LABELS[agent]}</span>
							{!isChecking && (isReady || probeFailure || checkFailed) ? ' again' : null}
						</CheckButton>
					)}
					{inApp && !isChecking && !terminalOpen && (
						<ProviderSignInAction
							provider={agent}
							request={request?.status === 'succeeded' ? null : request}
							host={online ? signIn.host : { state: 'offline' }}
							isStarting={signIn.isStarting}
							hasWorkingSignIn={signedInAt !== null}
							size="xs"
							onSignIn={signIn.start}
							onCancel={signIn.cancel}
						/>
					)}
				</SignInRowActions>
			)}
			{showMessages && (
				<SignInRowDetail>
					<ProviderSignInMessages
						request={request}
						size="xs"
						onSubmitCode={signIn.submitCode}
						onOpenUrl={(url) => void openExternalUrl(url)}
					/>
				</SignInRowDetail>
			)}
			{!active && !isChecking && (failure || children) && (
				<SignInRowDetail>
					{failure ? (
						<AgentFailureDetails
							agent={agent}
							failure={failure}
							localHostId={localHostId}
							executablePath={executablePath}
							installationSource={connection?.installationSource ?? null}
							onCheck={onCheck}
							onTerminalOpenChange={setTerminalOpen}
							providerInRow={!!inApp}
						/>
					) : (
						children
					)}
				</SignInRowDetail>
			)}
		</SignInAgentRow>
	)
}
