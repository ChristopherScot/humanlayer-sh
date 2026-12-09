import { Button } from '@humanlayer/ui/components/button'
import { useMutation } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { useAuth } from '@workos-inc/authkit-react'

import { WiredProviderSignInCard } from '@/components/provider-sign-in/WiredProviderSignInCard'
import { useIsHostOnline } from '@/hooks/live-queries/use-is-host-online'
import { useAgentConnectionsStore } from '@/hooks/stores/agentConnectionsStore'
import { isLocalDaemonStarting, useLocalDaemonLaunchStore } from '@/hooks/stores/localDaemonLaunchStore'
import { turnOnLocalDaemon } from '@/hooks/stores/localDaemonPolicyStore'
import { useSettingsStore } from '@/hooks/stores/settingsStore'
import { useLocalHostId } from '@/hooks/use-colocated'
import { useMinimalistLayout } from '@/hooks/use-minimalist-layout'
import { useUserInfo } from '@/hooks/useUserInfo'
import { type CodingAgent, probeCodingAgent } from '@/integrations/desktop/diagnostics'
import { pickExistingDirectory } from '@/integrations/desktop/directory-picker'

import { AGENT_LABELS } from './agent-setup/agent-status'
import { Command } from './Command'
import { getClaudeRepairCommand, getProbeFailureSummary } from './probe-repair'

export function WiredLocalAgentSetup() {
	const localHostId = useLocalHostId()
	const { user } = useAuth()
	const { dbOrganizationId } = useUserInfo()
	const enabled = useSettingsStore((state) => state.localDaemonEnabled)
	const phase = useLocalDaemonLaunchStore((state) => state.phase)
	const identity =
		localHostId && user && dbOrganizationId
			? { hostId: localHostId, userId: user.id, organizationId: dbOrganizationId }
			: null
	const { isOnline } = useIsHostOnline(identity)
	if (!enabled) return <Button onClick={() => void turnOnLocalDaemon()}>Connect this Mac</Button>
	if (!identity || !isOnline)
		return (
			<div className="space-y-3">
				<p role="status">
					{phase === 'failed' ? 'Could not connect this Mac.' : 'Waiting for this Mac to come online…'}
				</p>
				{phase === 'failed' && (
					<Button onClick={() => useLocalDaemonLaunchStore.getState().retryLaunch()}>Retry connection</Button>
				)}
				{!isLocalDaemonStarting(phase) && (
					<Link className="underline" to="/settings/daemons">
						Open host settings
					</Link>
				)}
			</div>
		)
	return (
		<LocalAgentChoice
			key={JSON.stringify([identity.hostId, identity.userId, identity.organizationId])}
			hostId={identity.hostId}
		/>
	)
}

function LocalAgentChoice({ hostId }: { hostId: string }) {
	const navigate = useNavigate()
	const minimalist = useMinimalistLayout()
	const check = useMutation({
		mutationFn: async (agent: CodingAgent) => {
			const preferredPath = agent === 'claude' ? useAgentConnectionsStore.getState().lastVerifiedClaudePath : null
			const result = await probeCodingAgent({ agent, preferredPath })
			if (preferredPath && result.status === 'failed' && result.failure.reason === 'not_found')
				return probeCodingAgent({ agent, preferredPath: null })
			return result
		},
		onSuccess: (result) => useAgentConnectionsStore.getState().recordProbeResult(result),
		retry: false,
		networkMode: 'always',
	})
	const chooseFolder = useMutation({
		mutationFn: async (agent: CodingAgent) => {
			const dir = await pickExistingDirectory()
			if (!dir) return
			if (minimalist) await navigate({ to: '/', search: { host: hostId, dir, localAgent: agent } })
			else await navigate({ to: '/sessions/draft', search: { hostId, workingDirectory: dir, localAgent: agent } })
		},
	})
	const result = check.data
	return (
		<div className="space-y-4">
			<h2 className="text-base font-medium">Which agent do you want to use on this Mac?</h2>
			<div className="flex gap-2">
				{(['claude', 'codex'] as const).map((agent) => (
					<Button
						key={agent}
						variant={check.variables === agent ? 'default' : 'outline'}
						disabled={check.isPending || chooseFolder.isPending}
						onClick={() => check.mutate(agent)}
					>
						{AGENT_LABELS[agent]}
					</Button>
				))}
			</div>
			<details className="text-sm">
				<summary>Sign in for skills that use the HumanLayer CLI</summary>
				<Command
					canCopy={false}
					label="Sign in with the same HumanLayer account and organization to verify CLI access."
				>
					{
						'"$HUMANLAYER_BUNDLED_CLI" login && "$HUMANLAYER_BUNDLED_CLI" --dev api sync online-hosts --limit 1 > /dev/null && echo "CLI connected"'
					}
				</Command>
			</details>
			{check.isPending && <p role="status">Checking {AGENT_LABELS[check.variables]}…</p>}
			{check.isError && <p role="alert">Could not check the agent. Select it to try again.</p>}
			{result?.status === 'ready' && (
				<Button disabled={chooseFolder.isPending} onClick={() => chooseFolder.mutate(result.agent)}>
					Choose a folder for your task
				</Button>
			)}
			{chooseFolder.isError && <p role="alert">Could not open the folder. Choose it again.</p>}
			{result?.status === 'failed' && (
				<>
					<p role="status">{getProbeFailureSummary(result.agent, result.failure.reason)}</p>
					{result.failure.reason === 'authentication_required' ? (
						<WiredProviderSignInCard
							key={result.agent}
							hostId={hostId}
							provider={result.agent}
							variant="inline"
							onSignedIn={() => check.mutate(result.agent)}
						/>
					) : result.agent === 'claude' &&
					  (result.failure.reason === 'not_found' || result.failure.reason === 'unsupported_version') ? (
						<Command
							label={
								result.failure.reason === 'not_found'
									? 'Install Claude Code, then select it above to check again.'
									: 'Update Claude Code, then select it above to check again.'
							}
						>
							{getClaudeRepairCommand(result.failure.reason, result.installationSource)}
						</Command>
					) : (
						<p>{result.failure.details}</p>
					)}
				</>
			)}
		</div>
	)
}
