import { Button } from '@humanlayer/ui/components/button'
import { and, eq, useLiveQuery } from '@tanstack/react-db'
import { useMutation } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { useAuth } from '@workos-inc/authkit-react'
import { formatDistanceToNowStrict } from 'date-fns'

import { AGENT_LABELS } from '@/components/onboarding/agent-setup/agent-status'
import { useAgentProbes } from '@/components/onboarding/agent-setup/useAgentProbes'
import { useSync } from '@/components/providers/SyncProvider'
import { useLocalDaemonLaunchStore } from '@/hooks/stores/localDaemonLaunchStore'
import { useLocalHostId } from '@/hooks/use-colocated'
import type { CodingAgent } from '@/integrations/desktop/diagnostics'
import { pickExistingDirectory } from '@/integrations/desktop/directory-picker'
import { selfHostedMacBuild } from '@/lib/config'
import { isDesktop } from '@/lib/utils'

import { CheckButton } from './CheckButton'
import { lastCheckedAt } from './sign-in-status'
import { SignInHost, SignInHostHeader } from './SignInHost'
import { useLocalAgentSignIn } from './useLocalAgentSignIn'
import { WiredLocalAgentRow } from './WiredLocalAgentRow'

function useLocalHost(localHostId: string | null) {
	const { onlineHostsCollection } = useSync()
	const { user } = useAuth()
	const hosts = useLiveQuery(
		(q) => {
			if (!localHostId || !user?.id) return undefined
			return q
				.from({ hosts: onlineHostsCollection })
				.where(({ hosts }) => and(eq(hosts.host_id, localHostId), eq(hosts.user_id, user.id)))
				.select(({ hosts }) => ({ hostName: hosts.host_name, status: hosts.status }))
		},
		[localHostId, onlineHostsCollection, user?.id],
	)
	return hosts.data?.[0]
}

export function WiredThisComputerSignIn({
	taskTarget,
	connected,
}: {
	taskTarget?: '/' | '/sessions/draft'
	connected?: boolean
}) {
	const localHostId = useLocalHostId()
	const host = useLocalHost(localHostId)
	const probes = useAgentProbes()
	const claude = useLocalAgentSignIn(localHostId, probes.forAgent('claude'))
	const codex = useLocalAgentSignIn(localHostId, probes.forAgent('codex'))
	const starting = useLocalDaemonLaunchStore((state) => state.phase === 'starting')
	if (!isDesktop()) return null

	const online = connected ?? host?.status === 'online'
	const checkedAt = selfHostedMacBuild ? null : lastCheckedAt(probes.connections)
	// Saving a newly verified Claude path replaces the daemon. Its running browser
	// approvals can't be transferred, but local Codex checks and CLI login can continue.
	const changingClaude = claude.isChecking || claude.active || claude.terminalOpen
	return (
		<SignInHost>
			<SignInHostHeader
				name={host?.hostName ?? 'This computer'}
				shortId={localHostId?.slice(0, 8) ?? null}
				online={online}
				isThisComputer
			>
				{checkedAt !== null ? (
					<span>checked {formatDistanceToNowStrict(checkedAt, { addSuffix: true })}</span>
				) : null}
				{!selfHostedMacBuild && (
					<CheckButton
						isChecking={claude.isChecking || codex.isChecking}
						onClick={() => {
							claude.retry()
							codex.retry()
						}}
					>
						Check both
					</CheckButton>
				)}
			</SignInHostHeader>
			{[claude, codex].map((row) => (
				<WiredLocalAgentRow
					key={row.agent}
					row={row}
					online={online}
					waitingForApproval={row.agent === 'claude' && codex.active && !changingClaude}
					blockBrowser={starting || (row.agent === 'codex' && changingClaude)}
				>
					{taskTarget && online && localHostId && !row.isChecking && row.isReady && (
						<WiredTaskDirectory hostId={localHostId} target={taskTarget} agent={row.agent} />
					)}
				</WiredLocalAgentRow>
			))}
		</SignInHost>
	)
}

function WiredTaskDirectory({
	hostId,
	target,
	agent,
}: {
	hostId: string
	target: '/' | '/sessions/draft'
	agent: CodingAgent
}) {
	const navigate = useNavigate()
	const choose = useMutation({
		mutationFn: async () => {
			const dir = await pickExistingDirectory()
			if (!dir) return
			if (target === '/') await navigate({ to: '/', search: { host: hostId, dir, localAgent: agent } })
			else await navigate({ to: '/sessions/draft', search: { hostId, workingDirectory: dir, localAgent: agent } })
		},
	})
	return (
		<div className="flex flex-wrap items-center gap-2">
			<Button disabled={choose.isPending} onClick={() => choose.mutate()}>
				Choose a directory for your task <span className="sr-only">with {AGENT_LABELS[agent]}</span>
			</Button>
			{choose.isError && <p role="alert">Could not open the directory. Choose it again.</p>}
		</div>
	)
}
