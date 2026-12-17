import { Button } from '@humanlayer/ui/components/button'
import { useQuery } from '@tanstack/react-query'
import { CheckCircle2 } from 'lucide-react'
import { useState } from 'react'

import { checkBundledCliSignIn } from '@/integrations/tauri/claude-diagnostics'

import { Command } from './Command'

const messages = {
	checking: 'Checking CLI access…',
	signing_in:
		'Approve access in your browser. If the terminal asks for an organization, choose the one you use here.',
	different_account: 'The CLI uses a different account or organization. Sign in with the one you use here.',
	sign_in_required: 'Sign in with the same account and organization you use here.',
	unavailable:
		'Could not check CLI access. Check your connection and try again. If the check still fails, sign in again.',
}

export function WiredBundledCliSignIn({ userId, organizationId }: { userId: string; organizationId: string }) {
	const [signingIn, setSigningIn] = useState(false)
	const check = useQuery({
		queryKey: ['bundled-cli-sign-in', userId, organizationId],
		queryFn: () => checkBundledCliSignIn(userId, organizationId),
		retry: false,
		networkMode: 'always',
		refetchOnWindowFocus: false,
		refetchOnReconnect: false,
		gcTime: 0,
	})
	const result = check.isError ? 'unavailable' : check.data
	const status = signingIn ? 'signing_in' : check.isFetching || !result ? 'checking' : result
	const recheck = () => void check.refetch()
	return (
		<section className="space-y-2 border-t pt-5 text-sm" aria-label="HumanLayer CLI">
			<div className="flex flex-wrap items-center gap-2">
				<h2 className="font-medium">HumanLayer CLI</h2>
				<span className="text-xs text-muted-foreground">Optional</span>
				<Button
					className="ml-auto"
					size="xs"
					variant="ghost"
					disabled={check.isFetching || signingIn}
					onClick={recheck}
				>
					Check CLI access
				</Button>
			</div>
			<p className="text-muted-foreground">Only skills that call the HumanLayer CLI need this sign-in.</p>
			<div role="status">
				{status === 'connected' ? (
					<p className="flex items-center gap-2">
						<CheckCircle2 className="size-4 text-[var(--terminal-success)]" />
						Connected to your account and organization
					</p>
				) : (
					<p>{messages[status]}</p>
				)}
			</div>
			{status !== 'checking' && status !== 'connected' && (
				<Command actionLabel="Sign in to the CLI" onExit={recheck} onOpenChange={setSigningIn}>
					{'"$HUMANLAYER_BUNDLED_CLI" login --open-browser'}
				</Command>
			)}
		</section>
	)
}
