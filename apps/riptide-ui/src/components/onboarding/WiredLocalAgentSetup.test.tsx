import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { WiredThisComputerSignIn } from '@/components/settings/agent-sign-in/WiredThisComputerSignIn'
import { useAgentConnectionsStore } from '@/hooks/stores/agentConnectionsStore'
import { useSettingsStore } from '@/hooks/stores/settingsStore'
import { type AgentProbeResult, probeCodingAgent } from '@/integrations/desktop/diagnostics'
import { pickExistingDirectory } from '@/integrations/desktop/directory-picker'
import { checkBundledCliSignIn, checkLocalAgentSignIn } from '@/integrations/tauri/claude-diagnostics'

import { WiredLocalAgentSetup } from './WiredLocalAgentSetup'

const navigate = vi.hoisted(() => vi.fn())
const host = vi.hoisted(() => ({ online: true, selfHosted: true, latest: new Map(), start: vi.fn(), cancel: vi.fn() }))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate, Link: 'a' }))
vi.mock('@workos-inc/authkit-react', () => ({ useAuth: () => ({ user: { id: 'user' } }) }))
vi.mock('@/lib/config', () => ({
	get selfHostedMacBuild() {
		return host.selfHosted
	},
	buildConfig: { type: 'local' },
}))
vi.mock('@/hooks/useUserInfo', () => ({ useUserInfo: () => ({ dbOrganizationId: 'org' }) }))
vi.mock('@/hooks/use-colocated', () => ({ useLocalHostId: () => 'mac' }))
vi.mock('@/hooks/live-queries/use-is-host-online', () => ({ useIsHostOnline: () => ({ isOnline: host.online }) }))
vi.mock('@/orpc/client', () => ({
	useRiptideApi: () => ({ client: { providerLogin: { create: host.start, cancel: host.cancel } } }),
}))
vi.mock('@/components/providers/SyncProvider', () => ({
	useSync: () => ({ providerLoginRequestsCollection: host.latest }),
	useSyncInternal: () => ({ confirmTx: { providerLoginRequests: async () => {} } }),
}))
vi.mock('@tanstack/react-db', () => ({
	useLiveQuery: (_query: unknown, [hostId, collection]: unknown[]) => ({
		data: !hostId
			? []
			: collection === host.latest
				? Array.from(host.latest, ([provider, row]) => ({ ...row, host_id: hostId, provider }))
				: [{ hostName: 'Mac', status: host.online ? 'online' : 'offline' }],
	}),
}))
vi.mock('@/integrations/desktop/diagnostics', () => ({ probeCodingAgent: vi.fn() }))
vi.mock('@/integrations/desktop/directory-picker', () => ({ pickExistingDirectory: vi.fn() }))
vi.mock('@/integrations/tauri/claude-diagnostics', () => ({
	checkBundledCliSignIn: vi.fn(),
	checkLocalAgentSignIn: vi.fn(),
}))
vi.mock('@/components/Terminal/TerminalPanel', () => ({
	TerminalPanel: ({ initialInput, onExit }: { initialInput: string; onExit: () => void }) => (
		<button onClick={onExit}>{initialInput}</button>
	),
}))

const ready = {
	status: 'ready',
	agent: 'claude',
	version: '2.1.345',
	installationSource: 'native',
	path: '/home/test/.local/bin/claude',
	checkedAt: Date.now(),
} as const satisfies AgentProbeResult

function setup(taskTarget?: '/' | '/sessions/draft') {
	const client = new QueryClient()
	const page = () => (
		<QueryClientProvider client={client}>
			<WiredLocalAgentSetup taskTarget={taskTarget} />
		</QueryClientProvider>
	)
	const view = render(page())
	return () => view.rerender(page())
}

beforeEach(() => {
	vi.stubGlobal('__TAURI__', {})
	host.online = true
	host.selfHosted = true
	host.latest.clear()
	host.start.mockResolvedValue({ transactionId: 1 })
	useSettingsStore.setState({
		localDaemonEnabled: true,
		claudeInAppSignInEnabled: false,
		codexInAppSignInEnabled: false,
	})
	vi.mocked(checkBundledCliSignIn).mockResolvedValue('connected')
	vi.mocked(checkLocalAgentSignIn).mockResolvedValue({ status: 'unavailable' })
})

afterEach(() => {
	vi.useRealTimers()
	vi.unstubAllGlobals()
	vi.resetAllMocks()
	useSettingsStore.setState(useSettingsStore.getInitialState())
	useAgentConnectionsStore.setState(useAgentConnectionsStore.getInitialState())
})

it('keeps CLI access separate from agent checks and verifies it again when the login shell exits', async () => {
	vi.mocked(checkBundledCliSignIn).mockResolvedValueOnce('different_account')
	vi.mocked(probeCodingAgent).mockResolvedValue(ready)
	setup()
	expect(await screen.findByText(/different account or organization/)).toBeInTheDocument()
	expect(checkBundledCliSignIn).toHaveBeenCalledWith('user', 'org')
	expect(probeCodingAgent).not.toHaveBeenCalled()
	fireEvent.click(screen.getByRole('button', { name: 'Check Claude Code' }))
	const claude = within(screen.getByRole('group', { name: 'Claude Code' }))
	expect(await claude.findByText('Ready')).toBeInTheDocument()
	fireEvent.click(screen.getByRole('button', { name: 'Sign in to the CLI' }))
	expect(screen.getByRole('button', { name: 'Check CLI access' })).toBeDisabled()
	fireEvent.click(
		await screen.findByRole('button', { name: '"$HUMANLAYER_BUNDLED_CLI" login --open-browser && exit' }),
	)
	expect(await screen.findByText(/Connected to your account/)).toBeInTheDocument()
	expect(screen.queryByText('Sign in to the CLI')).not.toBeInTheDocument()
	expect(screen.queryByText(/Choose a directory/)).not.toBeInTheDocument()
	expect(checkBundledCliSignIn).toHaveBeenCalledTimes(2)
	expect(probeCodingAgent).toHaveBeenCalledTimes(1)
	expect(claude.getByText('Ready')).toBeInTheDocument()
})

it('recovers a moved Claude install offline and keeps the fresh check through a daemon restart', async () => {
	host.online = false
	vi.mocked(checkLocalAgentSignIn).mockImplementation(async (agent) => ({
		status: agent === 'claude' ? 'signed_in' : 'unavailable',
	}))
	useAgentConnectionsStore.getState().recordProbeResult(ready)
	vi.mocked(probeCodingAgent)
		.mockResolvedValueOnce({ ...ready, status: 'failed', failure: { reason: 'not_found', details: '' } })
		.mockResolvedValueOnce({ ...ready, path: '/new/claude' })
		.mockRejectedValueOnce(new Error('offline'))
	vi.mocked(pickExistingDirectory).mockResolvedValue('/repo')
	const refresh = setup('/')
	expect(await screen.findByText('Signed in')).toBeInTheDocument()
	expect(checkLocalAgentSignIn).toHaveBeenCalledWith('claude', ready.path)
	expect(screen.queryByText('Ready')).not.toBeInTheDocument()
	expect(await screen.findByText(/Connected to your account/)).toBeInTheDocument()
	expect(screen.queryByRole('button', { name: /Choose a directory/ })).not.toBeInTheDocument()
	fireEvent.click(screen.getByRole('button', { name: 'Check Claude Code' }))
	expect(await screen.findByText('Ready')).toBeInTheDocument()
	expect(useAgentConnectionsStore.getState().lastVerifiedClaudePath).toBe('/new/claude')
	expect(screen.queryByText(/Choose a directory/)).not.toBeInTheDocument()
	host.online = true
	refresh()
	const choose = await screen.findByRole('button', { name: 'Choose a directory for your task with Claude Code' })
	expect(vi.mocked(probeCodingAgent).mock.calls).toEqual([
		[{ agent: 'claude', preferredPath: ready.path }],
		[{ agent: 'claude', preferredPath: null }],
	])
	fireEvent.click(choose)
	await waitFor(() =>
		expect(navigate).toHaveBeenCalledWith({ to: '/', search: { host: 'mac', dir: '/repo', localAgent: 'claude' } }),
	)
	fireEvent.click(screen.getByRole('button', { name: 'Check Claude Code again' }))
	expect(await screen.findByText(/Could not check Claude Code/)).toBeInTheDocument()
	expect(screen.queryByText('Ready')).not.toBeInTheDocument()
	expect(screen.queryByText(/Choose a directory/)).not.toBeInTheDocument()
})

it('rechecks Codex after terminal sign-in and carries the verified agent into a standard draft', async () => {
	const codex = { ...ready, agent: 'codex', path: '/app/bin/humanlayer' } as const
	vi.mocked(probeCodingAgent)
		.mockResolvedValueOnce({
			...codex,
			status: 'failed',
			failure: { reason: 'authentication_required', details: '' },
		})
		.mockResolvedValueOnce(codex)
	vi.mocked(pickExistingDirectory).mockResolvedValue('/repo')
	setup('/sessions/draft')
	fireEvent.click(screen.getByRole('button', { name: 'Check Codex' }))
	fireEvent.click(await screen.findByRole('button', { name: 'Run' }))
	expect(screen.queryByRole('button', { name: 'Check Codex again' })).not.toBeInTheDocument()
	expect(screen.queryByRole('button', { name: 'Check both' })).not.toBeInTheDocument()
	expect(screen.queryByText(/Choose a directory/)).not.toBeInTheDocument()
	fireEvent.click(await screen.findByRole('button', { name: /agents auth codex login && exit/ }))
	fireEvent.click(await screen.findByRole('button', { name: 'Choose a directory for your task with Codex' }))
	await waitFor(() =>
		expect(navigate).toHaveBeenCalledWith({
			to: '/sessions/draft',
			search: { hostId: 'mac', workingDirectory: '/repo', localAgent: 'codex' },
		}),
	)
	expect(probeCodingAgent).toHaveBeenCalledTimes(2)
	expect(checkBundledCliSignIn).toHaveBeenCalledTimes(1)
})

it('waits for browser approval before checking only the selected agent, even when the CLI is unavailable', async () => {
	useSettingsStore.setState({ claudeInAppSignInEnabled: true, codexInAppSignInEnabled: true })
	vi.mocked(checkBundledCliSignIn).mockRejectedValue(new Error('unavailable'))
	vi.mocked(probeCodingAgent).mockResolvedValue(ready)
	const refresh = setup('/')
	expect(await screen.findByText(/Could not check CLI access/)).toBeInTheDocument()
	fireEvent.click(screen.getByRole('button', { name: 'Sign in to Claude' }))
	expect(host.start).toHaveBeenCalledWith({ hostId: 'mac', provider: 'claude' })
	host.latest.set('claude', {
		id: 'request',
		status: 'awaiting_approval',
		url: 'https://example.com',
		user_code: null,
		submitted_code: null,
	})
	refresh()
	expect(screen.getByText('Signing in…')).toBeInTheDocument()
	const code = screen.getByRole('textbox', { name: 'Code from the browser' })
	fireEvent.change(code, { target: { value: 'example' } })
	host.online = false
	refresh()
	expect(screen.getByRole('textbox', { name: 'Code from the browser' })).toHaveValue('example')
	expect(screen.queryByRole('button', { name: 'Check Claude Code' })).not.toBeInTheDocument()
	expect(screen.getByRole('button', { name: 'Check Codex' })).toBeEnabled()
	expect(probeCodingAgent).not.toHaveBeenCalled()
	host.latest.set('claude', { id: 'request', status: 'succeeded' })
	host.online = true
	refresh()
	expect(
		await screen.findByRole('button', { name: 'Choose a directory for your task with Claude Code' }),
	).toBeEnabled()
	expect(probeCodingAgent).toHaveBeenCalledExactlyOnceWith({ agent: 'claude', preferredPath: null })
})

it.each(['cancelled', 'failed', 'succeeded'] as const)(
	'checks the final credentials once when a late approval is %s during terminal sign-in',
	async (outcome) => {
		useSettingsStore.setState({ claudeInAppSignInEnabled: true })
		vi.mocked(checkLocalAgentSignIn).mockImplementation(async (agent) =>
			agent === 'claude' ? { status: 'sign_in_required', path: ready.path } : { status: 'signed_in' },
		)
		const earlier = {
			id: 'request',
			created_at: BigInt(ready.checkedAt - 1000),
			status: 'failed',
			error: 'Approval expired',
			updated_at: BigInt(ready.checkedAt - 1),
		}
		host.latest.set('claude', earlier)
		vi.mocked(probeCodingAgent).mockResolvedValueOnce(ready)
		const refresh = setup('/')
		expect(await screen.findByText('Sign-in required')).toBeInTheDocument()
		expect(screen.getByText('Signed in')).toBeInTheDocument()
		expect(probeCodingAgent).not.toHaveBeenCalled()
		fireEvent.click(await screen.findByText('Use the terminal instead'))
		expect(screen.getByText('Approval expired')).toBeInTheDocument()
		fireEvent.click(screen.getByRole('button', { name: 'Run' }))
		expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument()
		const terminal = await screen.findByRole('button', { name: /auth login && exit/ })
		const late = {
			id: 'late',
			status: 'requested',
			created_at: BigInt(Date.now()),
			expires_at: BigInt(Date.now() + 60_000),
		}
		host.latest.set('claude', late)
		const cancel = Promise.withResolvers<{ transactionId: number }>()
		host.cancel.mockReturnValueOnce(cancel.promise)
		refresh()
		expect(terminal).toBeInTheDocument()
		fireEvent.click(terminal)
		expect(host.cancel).toHaveBeenCalledExactlyOnceWith({ requestId: 'late' })
		await act(async () => cancel.resolve({ transactionId: 2 }))
		host.online = false
		refresh()
		host.latest.clear()
		refresh()
		expect(screen.getByText('Signing in…')).toBeInTheDocument()
		host.latest.set('claude', earlier)
		refresh()
		expect(screen.getByText('Signing in…')).toBeInTheDocument()
		expect(probeCodingAgent).not.toHaveBeenCalled()
		expect(screen.queryByText(/Choose a directory/)).not.toBeInTheDocument()
		host.online = true
		host.latest.set('claude', { ...late, status: outcome })
		refresh()
		expect(await screen.findByText('Ready')).toBeInTheDocument()
		expect(screen.getByRole('button', { name: 'Choose a directory for your task with Claude Code' })).toBeEnabled()
		expect(screen.queryByText('Approval expired')).not.toBeInTheDocument()
		expect(probeCodingAgent).toHaveBeenCalledExactlyOnceWith({ agent: 'claude', preferredPath: ready.path })
		cleanup()
		vi.mocked(checkLocalAgentSignIn).mockResolvedValue({ status: 'signed_in' })
		setup('/')
		const claude = within(screen.getByRole('group', { name: 'Claude Code' }))
		expect(await claude.findByText('Signed in')).toBeInTheDocument()
		expect(claude.queryByText('Approval expired')).not.toBeInTheDocument()
		expect(claude.queryByText(/Choose a directory/)).not.toBeInTheDocument()
	},
)

it('retries the same custom Claude executable after a timeout', async () => {
	const path = '/custom/bin/claude'
	vi.mocked(probeCodingAgent)
		.mockResolvedValueOnce({
			...ready,
			status: 'failed',
			path: null,
			failure: { reason: 'not_found', details: '' },
		})
		.mockResolvedValueOnce({ ...ready, status: 'failed', path, failure: { reason: 'timed_out', details: '' } })
		.mockResolvedValueOnce({ ...ready, path })
	setup('/')
	fireEvent.click(screen.getByRole('button', { name: 'Check Claude Code' }))
	fireEvent.change(await screen.findByLabelText('Claude executable path'), { target: { value: path } })
	fireEvent.click(screen.getByRole('button', { name: 'Check path' }))
	expect(await screen.findByText(/took too long/)).toBeInTheDocument()
	fireEvent.click(screen.getByRole('button', { name: 'Check Claude Code again' }))
	expect(await screen.findByText('Ready')).toBeInTheDocument()
	expect(vi.mocked(probeCodingAgent).mock.calls.map(([input]) => input.preferredPath)).toEqual([null, path, path])
})

it('keeps the ordinary desktop check available after Check both interrupts a repair', async () => {
	host.selfHosted = false
	const failed = { ...ready, status: 'failed', failure: { reason: 'authentication_required', details: '' } } as const
	useAgentConnectionsStore.getState().recordProbeResult(failed)
	vi.mocked(probeCodingAgent).mockImplementation(async ({ agent }) =>
		agent === 'claude' ? failed : { ...ready, agent },
	)
	render(
		<QueryClientProvider client={new QueryClient()}>
			<WiredThisComputerSignIn />
		</QueryClientProvider>,
	)
	const claude = within(screen.getByRole('group', { name: 'Claude Code' }))
	fireEvent.click(claude.getByRole('button', { name: 'Run' }))
	expect(await claude.findByRole('button', { name: /auth login/ })).toBeInTheDocument()
	fireEvent.click(screen.getByRole('button', { name: 'Check both' }))
	await screen.findByText('Ready')
	expect(claude.getByText('Sign-in required')).toBeInTheDocument()
	expect(claude.getByRole('button', { name: /Check.*again/ })).toBeEnabled()
	expect(checkLocalAgentSignIn).not.toHaveBeenCalled()
})

it('protects ChatGPT approval from a daemon restart and releases the controls when approval expires offline', async () => {
	useSettingsStore.setState({ codexInAppSignInEnabled: true })
	const refresh = setup('/')
	await screen.findByText(/Connected to your account/)
	vi.useFakeTimers()
	host.latest.set('codex', {
		id: 'pending',
		status: 'awaiting_approval',
		expires_at: BigInt(Date.now() + 600_000),
		url: 'https://example.test',
		user_code: 'example',
	})
	refresh()
	expect(screen.getByRole('button', { name: 'Check Claude Code' })).toBeDisabled()
	expect(screen.getByRole('button', { name: 'Cancel' })).toBeEnabled()
	host.online = false
	refresh()
	expect(screen.getByText('Signing in…')).toBeInTheDocument()
	await act(async () => vi.advanceTimersByTimeAsync(600_001))
	expect(screen.queryByText('Signing in…')).not.toBeInTheDocument()
	expect(screen.getByRole('button', { name: 'Check Claude Code' })).toBeEnabled()
	expect(screen.getByRole('button', { name: 'Check Codex' })).toBeEnabled()
	expect(probeCodingAgent).not.toHaveBeenCalled()
})

it('keeps independent checks available while a Claude check could replace the daemon', async () => {
	useSettingsStore.setState({ codexInAppSignInEnabled: true })
	const check = Promise.withResolvers<AgentProbeResult>()
	vi.mocked(probeCodingAgent).mockReturnValueOnce(check.promise)
	setup('/')
	fireEvent.click(screen.getByRole('button', { name: 'Check Claude Code' }))
	await waitFor(() => expect(screen.getByRole('button', { name: 'Sign in to ChatGPT' })).toBeDisabled())
	expect(screen.getByRole('button', { name: 'Check Codex' })).toBeEnabled()
	check.resolve(ready)
	await screen.findByText('Ready')
	expect(screen.getByRole('button', { name: 'Sign in to ChatGPT' })).toBeEnabled()
})
