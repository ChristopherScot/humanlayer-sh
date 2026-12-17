import type { ReactNode } from 'react'

import { AGENT_LABELS } from '@/components/onboarding/agent-setup/agent-status'
import { AgentFailureDetails } from '@/components/onboarding/agent-setup/AgentFailureDetails'
import { ProviderSignInAction, ProviderSignInMessages } from '@/components/provider-sign-in/ProviderSignInCard'
import { openExternalUrl } from '@/integrations/desktop/external-url'
import { selfHostedMacBuild } from '@/lib/config'

import { CheckButton } from './CheckButton'
import { SignInAgentRow, SignInRowActions, SignInRowDetail } from './SignInHost'
import type { useLocalAgentSignIn } from './useLocalAgentSignIn'
import { WiredLocalAgentStatus } from './WiredLocalAgentStatus'
import { WiredProviderSignInCells } from './WiredProviderSignInCells'

export function WiredLocalAgentRow({
	row,
	online,
	waitingForApproval,
	blockBrowser,
	children,
}: {
	row: ReturnType<typeof useLocalAgentSignIn>
	online: boolean
	waitingForApproval: boolean
	blockBrowser: boolean
	children?: ReactNode
}) {
	const {
		agent,
		localHostId,
		connection,
		isChecking,
		checkFailed,
		retry,
		terminalOpen,
		failure,
		active,
		inApp,
		provider,
		isReady,
		signIn,
		executablePath,
	} = row
	const { request } = signIn
	return (
		<SignInAgentRow name={AGENT_LABELS[agent]}>
			<WiredLocalAgentStatus
				agent={agent}
				connection={connection}
				isChecking={isChecking}
				checkFailed={checkFailed}
				signingIn={active || (terminalOpen && failure?.reason === 'authentication_required')}
				readingCredentials={row.readingCredentials}
				credentials={row.credentials}
			/>
			{!selfHostedMacBuild && isReady && provider && localHostId ? (
				<WiredProviderSignInCells hostId={localHostId} provider={provider} isColocated onSignedIn={retry} />
			) : (
				<SignInRowActions>
					{!active && !terminalOpen && (selfHostedMacBuild || !isReady) && (
						<CheckButton
							isChecking={isChecking}
							primary={!inApp && !isReady && !failure}
							disabled={waitingForApproval}
							onClick={retry}
						>
							{isChecking ? 'Checking…' : 'Check'} <span className="sr-only">{AGENT_LABELS[agent]}</span>
							{!isChecking && (isReady || connection?.status === 'failed' || checkFailed)
								? ' again'
								: null}
						</CheckButton>
					)}
					{inApp && !isChecking && !terminalOpen && (
						<ProviderSignInAction
							provider={agent}
							request={request?.status === 'succeeded' ? null : request}
							host={online ? signIn.host : { state: 'offline' }}
							isStarting={signIn.isStarting}
							disabled={blockBrowser || waitingForApproval}
							hasWorkingSignIn={row.hasWorkingSignIn}
							size="xs"
							onSignIn={signIn.start}
							onCancel={signIn.cancel}
						/>
					)}
				</SignInRowActions>
			)}
			{row.showMessages && (
				<SignInRowDetail>
					<ProviderSignInMessages
						request={request}
						size="xs"
						onSubmitCode={signIn.submitCode}
						onOpenUrl={(url) => void openExternalUrl(url)}
					/>
				</SignInRowDetail>
			)}
			{waitingForApproval && (
				<SignInRowDetail>Finish signing in to ChatGPT before checking Claude Code.</SignInRowDetail>
			)}
			{!active && !isChecking && (failure || children) && (
				<SignInRowDetail>
					{failure ? (
						<fieldset disabled={waitingForApproval} className="min-w-0 space-y-2">
							<AgentFailureDetails
								agent={agent}
								failure={failure}
								localHostId={localHostId}
								executablePath={executablePath}
								installationSource={connection?.installationSource ?? null}
								onCheck={row.onRepair}
								onTerminalOpenChange={row.onTerminalOpenChange}
								providerInRow={inApp}
							/>
						</fieldset>
					) : (
						children
					)}
				</SignInRowDetail>
			)}
		</SignInAgentRow>
	)
}
