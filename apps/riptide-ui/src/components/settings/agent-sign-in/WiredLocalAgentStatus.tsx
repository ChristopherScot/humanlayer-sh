import { AGENT_LABELS, agentPanelStatus } from '@/components/onboarding/agent-setup/agent-status'
import { AgentReadyDetails } from '@/components/onboarding/agent-setup/AgentReadyDetails'
import { type AgentConnection, useAgentConnectionsStore } from '@/hooks/stores/agentConnectionsStore'
import type { CodingAgent } from '@/integrations/desktop/diagnostics'
import type { AgentSignIn } from '@/integrations/tauri/claude-diagnostics'

import { checkStatusTone } from './sign-in-status'
import { SignInRowStatus } from './SignInHost'

type ReadyConnection = Extract<AgentConnection, { status: 'ready' }>

function useShowInstallationAdvice(agent: CodingAgent, connection: ReadyConnection | null): boolean {
	const dismissed = useAgentConnectionsStore((state) => state.dismissedInstallationAdvice.claude)
	return (
		agent === 'claude' &&
		connection !== null &&
		connection.installationSource !== 'native' &&
		connection.installationSource !== 'standalone' &&
		dismissed !== connection.installationSource
	)
}

export function WiredLocalAgentStatus({
	agent,
	connection,
	isChecking,
	checkFailed,
	signingIn,
	readingCredentials,
	credentials,
}: {
	agent: CodingAgent
	connection: AgentConnection | undefined
	isChecking: boolean
	checkFailed: boolean
	signingIn: boolean
	readingCredentials: boolean
	credentials?: AgentSignIn['status']
}) {
	const label = AGENT_LABELS[agent]
	const { isReady, failure, statusLabel } = agentPanelStatus(connection, isChecking)
	const readyConnection = connection?.status === 'ready' ? connection : null
	const showInstallationAdvice = useShowInstallationAdvice(agent, readyConnection)
	const dismissInstallationAdvice = useAgentConnectionsStore((state) => state.dismissInstallationAdvice)

	if (signingIn) return <SignInRowStatus label="Signing in…" tone="active" />
	if (readingCredentials) return <SignInRowStatus label="Checking sign-in…" tone="active" />
	if (credentials === 'signed_in') return <SignInRowStatus label="Signed in" tone="ready" />
	if (credentials === 'sign_in_required') return <SignInRowStatus label="Sign-in required" tone="idle" />
	if (isChecking) return <SignInRowStatus label={statusLabel} tone="active" />
	if (checkFailed)
		return (
			<SignInRowStatus label="Check unavailable" tone="failed">
				<p>Could not check {label}. Run the check again.</p>
			</SignInRowStatus>
		)
	return (
		<SignInRowStatus
			label={statusLabel}
			tone={checkStatusTone(
				isReady,
				failure !== null && failure.reason !== 'authentication_required',
				isChecking,
			)}
		>
			{readyConnection ? (
				<AgentReadyDetails
					agent={agent}
					connection={readyConnection}
					probeError={null}
					showInstallationAdvice={showInstallationAdvice}
					onDismissInstallationAdvice={() =>
						dismissInstallationAdvice(agent, readyConnection.installationSource)
					}
				/>
			) : null}
		</SignInRowStatus>
	)
}
