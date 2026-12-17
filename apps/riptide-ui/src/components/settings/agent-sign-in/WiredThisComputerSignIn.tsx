import { Button } from '@humanlayer/ui/components/button'
import { and, eq, useLiveQuery } from '@tanstack/react-db'
import { useMutation } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { useAuth } from '@workos-inc/authkit-react'
import { formatDistanceToNowStrict } from 'date-fns'

import { AGENT_LABELS } from '@/components/onboarding/agent-setup/agent-status'
import { useAgentProbes } from '@/components/onboarding/agent-setup/useAgentProbes'
import { useSync } from '@/components/providers/SyncProvider'
import { useLocalHostId } from '@/hooks/use-colocated'
import type { CodingAgent } from '@/integrations/desktop/diagnostics'
import { pickExistingDirectory } from '@/integrations/desktop/directory-picker'
import { selfHostedMacBuild } from '@/lib/config'
import { isDesktop } from '@/lib/utils'

import { CheckButton } from './CheckButton'
import { lastCheckedAt } from './sign-in-status'
import { SignInHost, SignInHostHeader } from './SignInHost'
import { WiredLocalAgentRow } from './WiredLocalAgentRow'

const AGENTS: readonly CodingAgent[] = ['claude', 'codex']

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
	const { connections, claudeProbe, codexProbe, isClaudeChecking, isCodexChecking, checkAgent } = useAgentProbes()

	if (!isDesktop()) return null

	const online = connected ?? host?.status === 'online'
	const checkedAt = selfHostedMacBuild ? null : lastCheckedAt(connections)
	const connectionFor = (agent: CodingAgent) => connections.find((connection) => connection.agent === agent)
	const probes = {
		claude: { isChecking: isClaudeChecking, error: claudeProbe.error, result: claudeProbe.data },
		codex: { isChecking: isCodexChecking, error: codexProbe.error, result: codexProbe.data },
	}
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
						isChecking={isClaudeChecking || isCodexChecking}
						onClick={() => {
							for (const agent of AGENTS) checkAgent(agent, connectionFor(agent)?.path ?? null)
						}}
					>
						Check both
					</CheckButton>
				)}
			</SignInHostHeader>
			{AGENTS.map((agent) => {
				const { isChecking, error, result } = probes[agent]
				const saved = connectionFor(agent)
				// A saved check may be from an older login. Only this setup's current result
				// can override the local credential check or take the user to a draft.
				const connection = !selfHostedMacBuild || result === saved ? saved : undefined
				return (
					<WiredLocalAgentRow
						key={agent}
						agent={agent}
						localHostId={localHostId}
						online={online}
						connection={connection}
						isChecking={isChecking}
						checkFailed={error !== null}
						onCheck={(path) => checkAgent(agent, path)}
					>
						{taskTarget && online && localHostId && !isChecking && connection?.status === 'ready' && (
							<WiredTaskDirectory hostId={localHostId} target={taskTarget} agent={agent} />
						)}
					</WiredLocalAgentRow>
				)
			})}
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
				Choose a directory for {AGENT_LABELS[agent]}
			</Button>
			{choose.isError && <p role="alert">Could not open the directory. Choose it again.</p>}
		</div>
	)
}
