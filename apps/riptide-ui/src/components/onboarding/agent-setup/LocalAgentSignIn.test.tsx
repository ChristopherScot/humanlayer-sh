import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

import { useSettingsStore } from '@/hooks/stores/settingsStore'

import { getRepairCommand } from './agent-status'
import { LocalAgentSignIn } from './LocalAgentSignIn'

vi.mock('@/lib/config', () => ({ selfHostedMacBuild: true, buildConfig: { type: 'local' } }))
vi.mock('@/components/provider-sign-in/WiredProviderSignInCard', () => ({
	WiredProviderSignInCard: () => <button>Provider sign-in</button>,
}))

vi.mock('@/components/Terminal/TerminalPanel', () => ({
	TerminalPanel: ({ initialInput }: { initialInput: string }) => <output>{initialInput}</output>,
}))

const initialSettings = useSettingsStore.getInitialState()
afterEach(() => {
	useSettingsStore.setState({
		claudeInAppSignInEnabled: initialSettings.claudeInAppSignInEnabled,
		codexInAppSignInEnabled: initialSettings.codexInAppSignInEnabled,
	})
})

it('runs Claude sign-in with the executable found by the local probe', async () => {
	useSettingsStore.setState({ claudeInAppSignInEnabled: false })
	const path = "/Users/Claude User's Mac/.local/bin/claude"
	render(<LocalAgentSignIn agent="claude" executablePath={path} localHostId="mac" onSignedIn={vi.fn()} />)
	fireEvent.click(screen.getByRole('button', { name: 'Run' }))
	expect((await screen.findByRole('status')).textContent).toBe(
		"'/Users/Claude User'\\''s Mac/.local/bin/claude' auth login && exit\n",
	)
})

it('offers the bundled terminal login when the user has disabled in-app Codex sign-in', () => {
	useSettingsStore.setState({ codexInAppSignInEnabled: false })
	render(<LocalAgentSignIn executablePath={null} agent="codex" localHostId="mac" onSignedIn={vi.fn()} />)
	expect(screen.getByText('"$HUMANLAYER_BUNDLED_CLI" agents auth codex login')).toBeInTheDocument()
	expect(screen.getByRole('button', { name: 'Run' })).toBeEnabled()
	expect(screen.queryByRole('button', { name: 'Copy' })).not.toBeInTheDocument()
	expect(screen.queryByRole('button', { name: 'Provider sign-in' })).not.toBeInTheDocument()
})

it.each(['not_found', 'unsupported_version', 'timed_out', 'smoke_test_failed'] as const)(
	'does not offer a global install for a bundled Codex CLI after %s',
	(reason) => expect(getRepairCommand('codex', reason, null, null)).toBeNull(),
)
