import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { pickExistingDirectory } from '@/integrations/desktop/directory-picker'
import type { HostView } from '@/minimalist/lib/data'

import { TargetMenu } from './LaunchMenus'

const { useProjects, useRecentDirectories, navigate } = vi.hoisted(() => ({
	useProjects: vi.fn(),
	useRecentDirectories: vi.fn(),
	navigate: vi.fn(),
}))

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate }))
vi.mock('@/integrations/desktop/directory-picker', () => ({ pickExistingDirectory: vi.fn() }))
vi.mock('@/minimalist/lib/data', () => ({ useHosts: vi.fn(), useProjects, useRecentDirectories }))
vi.mock('@/minimalist/components/Menu', async (importOriginal) => ({
	...(await importOriginal<typeof import('@/minimalist/components/Menu')>()),
	Menu: ({ open, children }: { open: boolean; children: ReactNode }) => (open ? <div>{children}</div> : null),
}))

const host = { host: { host_id: 'vm' }, name: 'vm', online: true } as unknown as HostView

beforeEach(() => {
	vi.clearAllMocks()
	useProjects.mockReturnValue({ data: [{ id: 'project', name: 'HumanLayer', repositories: [] }] })
	useRecentDirectories.mockReturnValue(['/home/me/notes', '/home/me/site'])
})

function renderMenu(target: Parameters<typeof TargetMenu>[0]['target'] = null, selectedHost = host) {
	const onPick = vi.fn()
	const onClose = vi.fn()
	const props = { anchor: { current: null }, onClose, host: selectedHost, target, onPick }
	const client = new QueryClient()
	const view = render(<TargetMenu open {...props} />, {
		wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
	})
	return { onPick, onClose, view, props }
}

describe('the new-task target menu', () => {
	it('keeps the project on cancel and applies the chosen directory only to this draft', async () => {
		const project = { kind: 'project', projectId: 'project', name: 'HumanLayer' } as const
		const { onPick, onClose } = renderMenu(project, { ...host, local: true })
		vi.mocked(pickExistingDirectory).mockResolvedValueOnce(null).mockResolvedValueOnce('/code/other')
		const browse = screen.getByRole('button', { name: 'Browse directories' })
		fireEvent.click(browse)
		await waitFor(() => expect(pickExistingDirectory).toHaveBeenCalledOnce())
		await waitFor(() => expect(browse).toBeEnabled())
		expect(onPick).not.toHaveBeenCalled()
		expect(onClose).not.toHaveBeenCalled()
		fireEvent.click(browse)
		await waitFor(() => expect(onPick).toHaveBeenCalledExactlyOnceWith({ kind: 'directory', path: '/code/other' }))
		expect(onClose).toHaveBeenCalledOnce()
		expect(navigate).not.toHaveBeenCalled()
	})

	it('discards a late local directory selection if the host changes', async () => {
		const { onPick, view, props } = renderMenu(null, { ...host, local: true })
		const selection = Promise.withResolvers<string>()
		vi.mocked(pickExistingDirectory).mockReturnValueOnce(selection.promise)
		fireEvent.click(screen.getByRole('button', { name: 'Browse directories' }))
		await waitFor(() => expect(pickExistingDirectory).toHaveBeenCalledOnce())
		view.rerender(<TargetMenu open {...props} host={host} />)
		expect(screen.queryByRole('button', { name: 'Browse directories' })).not.toBeInTheDocument()
		await act(async () => selection.resolve('/code/local-only'))
		expect(onPick).not.toHaveBeenCalled()
	})

	it("lists projects, then the host's recent directories, and picks one", () => {
		const { onPick, onClose } = renderMenu({ kind: 'directory', path: '/home/me/site' })
		expect(screen.getByText('Projects')).toBeInTheDocument()
		expect(screen.getByText('Directories on vm')).toBeInTheDocument()
		expect(useRecentDirectories).toHaveBeenCalledWith('vm')
		expect(screen.getByRole('button', { name: /^site/ })).toHaveTextContent('✓')
		expect(screen.getByRole('button', { name: /^notes/ })).not.toHaveTextContent('✓')
		fireEvent.click(screen.getByRole('button', { name: /^notes/ }))
		expect(onPick).toHaveBeenCalledWith({ kind: 'directory', path: '/home/me/notes' })
		expect(onClose).toHaveBeenCalled()
	})

	it('picks a typed path and keeps a half-typed one while closed', () => {
		const { onPick, view, props } = renderMenu()
		fireEvent.change(screen.getByRole('textbox', { name: 'Directory path' }), { target: { value: '~/half' } })
		view.rerender(<TargetMenu open={false} {...props} />)
		view.rerender(<TargetMenu open {...props} />)
		const path = screen.getByRole('textbox', { name: 'Directory path' })
		expect(path).toHaveValue('~/half')
		fireEvent.change(path, { target: { value: ' ~/code/app ' } })
		fireEvent.click(screen.getByRole('button', { name: 'Use directory' }))
		expect(onPick).toHaveBeenCalledWith({ kind: 'directory', path: '~/code/app' })
		expect(screen.getByRole('textbox', { name: 'Directory path' })).toHaveValue('')
	})
})
