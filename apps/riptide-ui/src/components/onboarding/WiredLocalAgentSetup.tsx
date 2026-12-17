import { Button } from '@humanlayer/ui/components/button'
import { Link } from '@tanstack/react-router'
import { useAuth } from '@workos-inc/authkit-react'

import { WiredThisComputerSignIn } from '@/components/settings/agent-sign-in/WiredThisComputerSignIn'
import { useIsHostOnline } from '@/hooks/live-queries/use-is-host-online'
import { isLocalDaemonStarting, useLocalDaemonLaunchStore } from '@/hooks/stores/localDaemonLaunchStore'
import { turnOnLocalDaemon } from '@/hooks/stores/localDaemonPolicyStore'
import { useSettingsStore } from '@/hooks/stores/settingsStore'
import { useLocalHostId } from '@/hooks/use-colocated'
import { useUserInfo } from '@/hooks/useUserInfo'

import { WiredBundledCliSignIn } from './WiredBundledCliSignIn'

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
	const connected = enabled && !!identity && isOnline
	// Verifying a new Claude path can restart the daemon. Local checks and CLI login
	// must survive that restart, and remain available if the old path prevented launch.
	return (
		<div className="space-y-6" key={JSON.stringify([localHostId, user?.id, dbOrganizationId])}>
			{!enabled ? (
				<Button onClick={() => void turnOnLocalDaemon()}>Connect this Mac</Button>
			) : !connected ? (
				<div className="flex flex-wrap items-center gap-3 text-sm">
					<p role="status">
						{phase === 'failed' ? 'Could not connect this Mac.' : 'Waiting for this Mac to come online…'}
					</p>
					{phase === 'failed' && (
						<Button onClick={() => useLocalDaemonLaunchStore.getState().retryLaunch()}>
							Retry connection
						</Button>
					)}
					{!isLocalDaemonStarting(phase) && (
						<Link className="underline" to="/settings/daemons">
							Open host settings
						</Link>
					)}
				</div>
			) : null}
			<div className="space-y-3">
				<p className="text-sm leading-6 text-balance text-muted-foreground">
					Each agent has its own sign-in on this Mac. You choose a project or directory when you create a
					task.
				</p>
				<WiredThisComputerSignIn connected={connected} />
				<p className="text-xs text-muted-foreground">Each check asks the agent for a short response.</p>
			</div>
			{user && dbOrganizationId && <WiredBundledCliSignIn userId={user.id} organizationId={dbOrganizationId} />}
		</div>
	)
}
