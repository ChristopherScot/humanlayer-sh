import { WiredProviderSignInCard } from '@/components/provider-sign-in/WiredProviderSignInCard'
import { useInAppSignInProvider } from '@/hooks/useInAppSignIn'
import type { CodingAgent } from '@/integrations/desktop/diagnostics'

import { Command } from '../Command'
import { getRepairCommand } from './agent-status'

export function LocalAgentSignIn({
	agent,
	executablePath,
	localHostId,
	onSignedIn,
	offerTerminalAlternative = false,
}: {
	agent: CodingAgent
	executablePath: string | null
	localHostId: string | null
	onSignedIn: () => void
	offerTerminalAlternative?: boolean
}) {
	const provider = useInAppSignInProvider(agent)
	const repair = getRepairCommand(agent, 'authentication_required', null, executablePath)
	const terminal = repair && <Command canCopy={repair.canCopy}>{repair.command}</Command>
	if (!provider) return terminal
	return (
		<WiredProviderSignInCard hostId={localHostId} provider={provider} variant="inline" onSignedIn={onSignedIn}>
			{offerTerminalAlternative && (
				<details className="text-xs">
					<summary className="cursor-pointer hover:text-foreground">Use the terminal instead</summary>
					<div className="mt-2">{terminal}</div>
				</details>
			)}
		</WiredProviderSignInCard>
	)
}
