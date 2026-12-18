import { useIsMutating, useMutation } from '@tanstack/react-query'
import { useRef } from 'react'

import { type AgentConnection, useAgentConnectionsStore } from '@/hooks/stores/agentConnectionsStore'
import { useMountEffect } from '@/hooks/useMountEffect'
import { type CodingAgent, probeCodingAgent } from '@/integrations/desktop/diagnostics'
import { selfHostedMacBuild } from '@/lib/config'

export interface AgentCheck {
	agent: CodingAgent
	connection: AgentConnection | undefined
	isChecking: boolean
	checkFailed: boolean
	check: (path: string | null) => void
	retry: () => void
}

async function checkClaude(path: string | null) {
	const savedPath = selfHostedMacBuild ? useAgentConnectionsStore.getState().lastVerifiedClaudePath : null
	const preferredPath = path ?? savedPath
	const result = await probeCodingAgent({ agent: 'claude', preferredPath })
	// A previously verified install may have moved. Keep an explicitly entered path exact.
	if (savedPath && !path && result.status === 'failed' && result.failure.reason === 'not_found')
		return probeCodingAgent({ agent: 'claude', preferredPath: null })
	return result
}

export function useAgentProbes(onAgentReady?: () => void) {
	const connections = useAgentConnectionsStore((state) => state.agentConnections)
	const recordProbeResult = useAgentConnectionsStore((state) => state.recordProbeResult)
	const mountedProbeStarted = useRef(false)

	const claudeProbe = useMutation({
		mutationKey: ['coding-agent-probe', 'claude'] as const,
		mutationFn: checkClaude,
		networkMode: 'always',
		retry: false,
		onSuccess: recordProbeResult,
	})
	const codexProbe = useMutation({
		mutationKey: ['coding-agent-probe', 'codex'] as const,
		mutationFn: (path: string | null) => probeCodingAgent({ agent: 'codex', preferredPath: path }),
		networkMode: 'always',
		retry: false,
		onSuccess: recordProbeResult,
	})

	const isClaudeChecking = useIsMutating({ mutationKey: ['coding-agent-probe', 'claude'] }) > 0
	const isCodexChecking = useIsMutating({ mutationKey: ['coding-agent-probe', 'codex'] }) > 0

	const checkAgent = (agent: CodingAgent, path: string | null) => {
		const probe = agent === 'claude' ? claudeProbe : codexProbe
		if (probe.isPending) return
		probe.mutate(path, {
			onSuccess: (result) => {
				if (result.status === 'ready') onAgentReady?.()
			},
		})
	}

	useMountEffect(() => {
		// A probe sends a real model request. The self-hosted setup only checks agents the user chooses.
		if (selfHostedMacBuild || mountedProbeStarted.current) return
		mountedProbeStarted.current = true
		for (const entry of connections) {
			if (entry.status === 'not_checked') checkAgent(entry.agent, null)
		}
	})

	function forAgent(agent: CodingAgent): AgentCheck {
		const probe = agent === 'claude' ? claudeProbe : codexProbe
		const saved = connections.find((entry) => entry.agent === agent)
		// A saved check may belong to an older login. Only a fresh check can mark an agent ready on this Mac.
		const connection = !selfHostedMacBuild || probe.data === saved ? saved : undefined
		return {
			agent,
			connection,
			isChecking: agent === 'claude' ? isClaudeChecking : isCodexChecking,
			checkFailed: probe.isError,
			check: (path: string | null) => checkAgent(agent, path),
			// Reuse an explicitly requested installation, even when its first check failed.
			retry: () => checkAgent(agent, selfHostedMacBuild ? (probe.variables ?? null) : (connection?.path ?? null)),
		}
	}

	return { connections, claudeProbe, codexProbe, isClaudeChecking, isCodexChecking, checkAgent, forAgent }
}
