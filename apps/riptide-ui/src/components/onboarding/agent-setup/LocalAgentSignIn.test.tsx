import { render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'

import { useSettingsStore } from '@/hooks/stores/settingsStore'

import { getRepairCommand } from './agent-status'
import { LocalAgentSignIn } from './LocalAgentSignIn'

vi.mock('@/lib/config', () => ({ selfHostedMacBuild: true, buildConfig: { type: 'local' } }))
vi.mock('@/components/provider-sign-in/WiredProviderSignInCard', () => ({
	WiredProviderSignInCard: () => <button>Provider sign-in</button>,
}))

it('offers the bundled terminal login when the user has disabled in-app Codex sign-in', () => {
	const previous = useSettingsStore.getState().codexInAppSignInEnabled
	useSettingsStore.setState({ codexInAppSignInEnabled: false })
	try {
		render(<LocalAgentSignIn agent="codex" localHostId="mac" onSignedIn={vi.fn()} />)
		expect(screen.getByText('"$HUMANLAYER_BUNDLED_CLI" agents auth codex login')).toBeInTheDocument()
		expect(screen.getByRole('button', { name: 'Run' })).toBeEnabled()
		expect(screen.queryByRole('button', { name: 'Copy' })).not.toBeInTheDocument()
		expect(screen.queryByRole('button', { name: 'Provider sign-in' })).not.toBeInTheDocument()
	} finally {
		useSettingsStore.setState({ codexInAppSignInEnabled: previous })
	}
})

it.each(['not_found', 'unsupported_version', 'timed_out', 'smoke_test_failed'] as const)(
	'does not offer a global install for a bundled Codex CLI after %s',
	(reason) => expect(getRepairCommand('codex', reason, null)).toBeNull(),
)
