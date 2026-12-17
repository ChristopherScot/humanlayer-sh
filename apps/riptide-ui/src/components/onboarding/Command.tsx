import { Button } from '@humanlayer/ui/components/button'
import { Copy, Play, Terminal } from 'lucide-react'
import { lazy, Suspense, useId, useState } from 'react'
import { toast } from 'sonner'

const TerminalPanel = lazy(() =>
	import('@/components/Terminal/TerminalPanel').then((module) => ({ default: module.TerminalPanel })),
)

export function Command({
	children,
	actionLabel,
	canCopy = true,
	onExit,
	onOpenChange,
}: {
	children: string
	actionLabel?: string
	canCopy?: boolean
	onExit?: () => void
	onOpenChange?: (open: boolean) => void
}) {
	const [terminalOpen, setOpen] = useState(false)
	const setTerminalOpen = (open: boolean) => {
		setOpen(open)
		onOpenChange?.(open)
	}
	const id = useId()
	const storageKey = onExit
		? `setup-${id}`
		: `onboarding-repair-${children.replaceAll(/[^a-z0-9]+/gi, '-').toLowerCase()}`

	return (
		<div className="space-y-2">
			{actionLabel ? (
				<Button
					type="button"
					variant="secondary"
					size="sm"
					disabled={terminalOpen}
					onClick={() => setTerminalOpen(true)}
				>
					<Terminal className="size-3.5" /> {actionLabel}
				</Button>
			) : (
				<>
					<p className="flex items-center gap-1.5 text-xs font-medium text-foreground">
						<Terminal className="size-3.5" /> Run this command to fix it
					</p>
					<div className="flex items-center gap-2 bg-muted/60 px-3 py-2 font-mono text-xs">
						<code className="min-w-0 flex-1 overflow-x-auto">{children}</code>
						{canCopy && (
							<Button
								type="button"
								variant="ghost"
								size="sm"
								onClick={() =>
									void navigator.clipboard
										.writeText(children)
										.then(() => toast.success('Command copied'))
								}
							>
								<Copy className="size-3.5" /> Copy
							</Button>
						)}
						<Button
							type="button"
							variant="ghost"
							size="sm"
							disabled={terminalOpen}
							onClick={() => setTerminalOpen(true)}
						>
							<Play className="size-3.5" /> Run
						</Button>
					</div>
				</>
			)}
			{terminalOpen ? (
				<Suspense fallback={<p className="p-3 text-xs text-muted-foreground">Opening terminal…</p>}>
					<TerminalPanel
						storageKey={storageKey}
						workingDirectory="~"
						initialInput={`${children}${onExit ? ' && exit' : ''}\n`}
						embedded
						fillHeight={false}
						isOpen
						onOpen={() => setTerminalOpen(true)}
						onClose={() => setTerminalOpen(false)}
						onExit={
							onExit &&
							(() => {
								setTerminalOpen(false)
								onExit()
							})
						}
					/>
				</Suspense>
			) : null}
		</div>
	)
}
