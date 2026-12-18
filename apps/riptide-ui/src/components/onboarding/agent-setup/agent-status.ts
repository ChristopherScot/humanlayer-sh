import { getHumanLayerCliInstallCommand } from '@humanlayer/ui/lib/humanlayer-cli'

import type { AgentConnection } from '@/hooks/stores/agentConnectionsStore'
import type { CodingAgent } from '@/integrations/desktop/diagnostics'
import { buildConfig, selfHostedMacBuild } from '@/lib/config'

import { getClaudeRepairCommand } from '../probe-repair'

export const AGENT_LABELS: Record<CodingAgent, string> = {
	claude: 'Claude Code',
	codex: 'Codex',
}

export type AgentFailure = NonNullable<Extract<AgentConnection, { status: 'failed' }>['failure']>

export function getRepairCommand(
	agent: CodingAgent,
	failureReason: AgentFailure['reason'],
	installationSource: string | null | undefined,
	executablePath: string | null,
): { command: string; canCopy?: boolean } | null {
	if (agent === 'codex') {
		if (selfHostedMacBuild) {
			return failureReason === 'authentication_required'
				? { command: '"$HUMANLAYER_BUNDLED_CLI" agents auth codex login', canCopy: false }
				: null
		}
		return { command: `${getHumanLayerCliInstallCommand(buildConfig.type)} && humanlayer agents auth codex login` }
	}
	if (
		failureReason === 'not_found' ||
		failureReason === 'authentication_required' ||
		failureReason === 'unsupported_version'
	) {
		return { command: getClaudeRepairCommand(failureReason, installationSource, executablePath) }
	}
	return null
}

function agentStatusLabel(isReady: boolean, isChecking: boolean, failure: AgentFailure | null): string {
	if (isChecking) return 'Checking…'
	if (isReady) return 'Ready'
	if (failure?.reason === 'authentication_required') return 'Sign-in required'
	if (failure) return 'Check failed'
	return 'Not checked'
}

export function agentPanelStatus(connection: AgentConnection | undefined, isChecking: boolean) {
	const isReady = connection?.status === 'ready'
	const failure = connection?.status === 'failed' ? connection.failure : null
	const panelClass = isReady
		? 'border-[var(--terminal-success)]/40 bg-[var(--terminal-success)]/5'
		: failure
			? 'border-[var(--terminal-error)]/40 bg-[var(--terminal-error)]/5'
			: 'border-border'
	const statusClass = isReady
		? 'text-[var(--terminal-success)]'
		: failure
			? 'text-destructive'
			: 'text-muted-foreground'
	return {
		isReady,
		failure,
		panelClass,
		statusClass,
		statusLabel: agentStatusLabel(isReady, isChecking, failure),
	}
}

export function connectStatusLabel(isChecking: boolean, anyAgentReady: boolean, readyCount: number): string {
	if (isChecking) return 'Checking...'
	if (anyAgentReady) return `${readyCount} agent${readyCount > 1 ? 's' : ''} ready`
	return 'Needs attention'
}
