import { Button } from '@humanlayer/ui/components/button'
import { useState } from 'react'

import type { CodingAgent } from '@/integrations/desktop/diagnostics'
import { selfHostedMacBuild } from '@/lib/config'

import { Command } from '../Command'
import { getProbeFailureSummary } from '../probe-repair'
import { type AgentFailure, getRepairCommand } from './agent-status'
import { LocalAgentSignIn } from './LocalAgentSignIn'

export function AgentFailureDetails({
	agent,
	failure,
	localHostId,
	installationSource,
	executablePath,
	onCheck,
	providerInRow = false,
	onTerminalOpenChange,
}: {
	agent: CodingAgent
	failure: AgentFailure
	localHostId: string | null
	installationSource: string | null | undefined
	executablePath: string | null
	onCheck: (path: string | null) => void
	providerInRow?: boolean
	onTerminalOpenChange?: (open: boolean) => void
}) {
	const [preferredPath, setPreferredPath] = useState('')
	const [terminalOpen, setTerminalOpen] = useState(false)
	const handleOpenChange = (open: boolean) => {
		setTerminalOpen(open)
		onTerminalOpenChange?.(open)
	}
	const repair = getRepairCommand(agent, failure.reason, installationSource, executablePath)
	return (
		<>
			{!providerInRow && <p>{getProbeFailureSummary(agent, failure.reason)}</p>}
			{failure.details ? (
				<details className="w-full text-left">
					<summary className="cursor-pointer font-mono text-xs text-muted-foreground hover:text-foreground">
						Show diagnostic output
					</summary>
					<pre className="mt-2 max-h-64 overflow-auto break-words bg-muted/50 p-3 font-mono text-xs whitespace-pre-wrap">
						{failure.details}
					</pre>
				</details>
			) : null}
			{failure.reason === 'authentication_required' ? (
				<LocalAgentSignIn
					agent={agent}
					localHostId={localHostId}
					executablePath={executablePath}
					onSignedIn={() => onCheck(executablePath)}
					providerInRow={providerInRow}
					onTerminalOpenChange={onTerminalOpenChange}
					offerTerminalAlternative
				/>
			) : repair ? (
				<>
					<Command
						canCopy={repair.canCopy}
						onOpenChange={handleOpenChange}
						onExit={
							selfHostedMacBuild
								? () => onCheck(failure.reason === 'not_found' ? null : executablePath)
								: undefined
						}
					>
						{repair.command}
					</Command>
					{failure.reason === 'not_found' && !terminalOpen ? (
						<form
							className="flex gap-2"
							onSubmit={(event) => {
								event.preventDefault()
								onCheck(preferredPath.trim() || null)
							}}
						>
							<input
								aria-label={`${agent === 'claude' ? 'Claude' : 'HumanLayer CLI'} executable path`}
								className="min-w-0 flex-1 border-b bg-transparent px-1 py-2 font-mono text-xs outline-none focus:border-primary"
								placeholder={
									agent === 'claude' ? '/absolute/path/to/claude' : '/absolute/path/to/humanlayer'
								}
								value={preferredPath}
								onChange={(event) => setPreferredPath(event.target.value)}
							/>
							<Button type="submit" variant="secondary" size="sm">
								Check path
							</Button>
						</form>
					) : null}
				</>
			) : null}
		</>
	)
}
