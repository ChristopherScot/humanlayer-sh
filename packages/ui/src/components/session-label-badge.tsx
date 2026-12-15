import type { PhaseLabel } from '@humanlayer/schemas/effect/session/phase-catalog'
import { cn } from '@humanlayer/ui/lib/utils'
import { Badge } from './badge'

export type SessionLabel = { name: string; title: string }

const FIRST_DESIGN_DOCUMENT_COLOR =
	'color-mix(in srgb, var(--terminal-label-purple, var(--terminal-accent-alt)) 85%, var(--terminal-fg))'
const SECOND_DESIGN_DOCUMENT_COLOR =
	'color-mix(in srgb, var(--terminal-label-purple, var(--terminal-accent-alt)) 70%, var(--terminal-fg))'

const FALLBACK_COLOR = 'var(--terminal-fg)'

/** Terminal colour for each phase label. The compiler asks for one whenever a phase is added. */
const LABEL_COLORS: Record<PhaseLabel | 'rpi:todo', string> = {
	// Todo phase - muted foreground (backlog)
	'rpi:todo': 'var(--terminal-fg-dim)',
	// Research questions - blue (scoping)
	'rpi:research-questions': 'var(--terminal-label-blue, var(--terminal-accent))',
	// Research phase - green (validated findings)
	'rpi:research': 'var(--terminal-label-green, var(--terminal-success))',
	// Design phase - purple (creative decisions)
	'rpi:design': 'var(--terminal-label-purple, var(--terminal-accent-alt))',
	// Design PRD and system design phases - lightened purple (the first design document)
	'rpi:design-prd': FIRST_DESIGN_DOCUMENT_COLOR,
	'rpi:design-system': FIRST_DESIGN_DOCUMENT_COLOR,
	// Design TDD and program design phases - lighter purple (technical detail)
	'rpi:design-tdd': SECOND_DESIGN_DOCUMENT_COLOR,
	'rpi:design-program': SECOND_DESIGN_DOCUMENT_COLOR,
	// Structure phase - pink (organizing)
	'rpi:structure': 'var(--terminal-label-pink, var(--terminal-warning))',
	// Plan phase - a pink/purple bridge into implementation
	'rpi:plan':
		'color-mix(in srgb, var(--terminal-label-pink, var(--terminal-color-13)) 65%, var(--terminal-label-purple, var(--terminal-color-13)))',
	// Worktree setup - muted gray (infrastructure)
	'rpi:worktree-setup': 'var(--terminal-fg-dim)',
	// Implementation phase - green (building)
	'rpi:implementation': 'var(--terminal-label-green, var(--terminal-success))',
	// Describe PR phase - bright blue (finalization)
	'rpi:describe-pr': 'var(--terminal-label-blue, var(--terminal-color-12))',
	// Review - plain foreground
	'rpi:review': FALLBACK_COLOR,
}

/** Longest first, so `rpi:research-questions` wins over `rpi:research`. */
const LABEL_COLOR_PREFIXES = Object.keys(LABEL_COLORS).sort((a, b) => b.length - a.length) as Array<
	keyof typeof LABEL_COLORS
>

/** The terminal colour for a session label, matched by its phase label prefix. */
export function getLabelColor(name: string | undefined | null): string {
	if (typeof name !== 'string') return FALLBACK_COLOR
	const prefix = LABEL_COLOR_PREFIXES.find((candidate) => name.startsWith(candidate))
	return prefix ? LABEL_COLORS[prefix] : FALLBACK_COLOR
}

export interface SessionLabelBadgeProps {
	label: SessionLabel
	className?: string
}

export function SessionLabelBadge({ label, className }: SessionLabelBadgeProps) {
	// Defensive: handle malformed label data
	if (!label || typeof label !== 'object') {
		console.warn('[SessionLabelBadge] Invalid label:', label)
		return null
	}

	const color = getLabelColor(label.name)
	const title = typeof label.title === 'string' ? label.title : String(label.name ?? 'unknown')

	return (
		<Badge
			variant="outline"
			className={cn('text-xs', className)}
			style={{
				borderColor: `color-mix(in srgb, ${color} 50%, transparent)`,
				backgroundColor: `color-mix(in srgb, ${color} 10%, transparent)`,
				color: color,
			}}
		>
			{title}
		</Badge>
	)
}

// Re-export RPI_LABELS from constants for backwards compatibility
export { RPI_LABELS } from '../constants/rpi-skills'
