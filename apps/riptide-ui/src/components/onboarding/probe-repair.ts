import type { CodingAgent } from '@/integrations/desktop/diagnostics'
import { selfHostedMacBuild } from '@/lib/config'

type ProbeFailureReason =
	| 'not_found'
	| 'unsupported_version'
	| 'authentication_required'
	| 'smoke_test_failed'
	| 'timed_out'
	| undefined

export function getClaudeRepairCommand(
	failureReason: ProbeFailureReason,
	installationSource: string | null | undefined,
	executablePath: string | null,
): string {
	// These commands are entered into an interactive shell. Keep terminal control characters out of its input.
	const claude =
		executablePath?.startsWith('/') && !/\p{Cc}/u.test(executablePath)
			? `'${executablePath.replaceAll("'", "'\\''")}'`
			: 'claude'
	if (failureReason === 'authentication_required') return `${claude} auth login`
	if (failureReason === 'not_found') return 'curl -fsSL https://claude.ai/install.sh | bash'
	if (failureReason === 'unsupported_version') {
		if (installationSource === 'homebrew') return 'brew upgrade --cask claude-code'
		if (installationSource === 'npm' || installationSource === 'nvm') {
			return 'npm install -g @anthropic-ai/claude-code@latest'
		}
		if (installationSource === 'bun') return 'bun add -g @anthropic-ai/claude-code@latest'
		return `${claude} update`
	}
	return `${claude} -p hi --model haiku`
}

export function getProbeFailureSummary(agent: CodingAgent, failureReason: ProbeFailureReason): string {
	if (failureReason === 'authentication_required') {
		return `${agent === 'claude' ? 'Claude' : 'Codex'} needs you to sign in.`
	}
	if (failureReason === 'not_found') {
		if (agent === 'codex' && selfHostedMacBuild)
			return 'Could not find the bundled HumanLayer CLI. Reinstall the desktop app, then check again.'
		return agent === 'claude'
			? 'Claude was not found on this device.'
			: 'HumanLayer CLI was not found in your shell.'
	}
	if (failureReason === 'unsupported_version') {
		if (agent === 'codex' && selfHostedMacBuild)
			return 'Update the desktop app to get the matching HumanLayer CLI, then check again.'
		return `${agent === 'claude' ? 'Claude' : 'HumanLayer CLI'} needs to be updated.`
	}
	if (failureReason === 'timed_out') {
		return `${agent === 'claude' ? 'Claude' : 'Codex'} took too long to respond.`
	}
	return `${agent === 'claude' ? 'Claude' : 'Codex'} did not complete the device check.`
}
