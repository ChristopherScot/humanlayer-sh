import { type PhaseLabel, sessionLabel } from './phase-catalog'

/**
 * RPI Skill definition - single source of truth for skill metadata
 */
export interface RpiSkill {
	/** Full command name with prefix (e.g., 'rpi:create-research-questions') */
	name: string
	/** Skill ID without prefix (e.g., 'create-research-questions') */
	skillId: string
	/** Session label for this skill */
	label: { name: PhaseLabel; title: string }
	/** Button text for next step prompts */
	buttonText: string
	/** How a hand-off to this skill is worded. Set on every skill a workflow hands off to. */
	handoff?: {
		/** Title of the session the hand-off starts ("Write PRD"). */
		title: string
		/** The next-step card's imperative ("Write the PRD"). */
		action: string
	}
}

export const RPI_SKILL_ALIASES = [
	{
		name: 'rpi:create-worktree',
		insertText: '/rpi:setup-worktree',
	},
	{
		name: 'rpi:configure-workspace',
		insertText: '/rpi:configure-workspaces',
	},
	{
		name: 'rpi:create-research-plan',
		insertText: '/rpi:create-research-questions',
	},
	{
		name: 'rpi:create-outline',
		insertText: '/rpi:create-structure-outline',
	},
	{
		name: 'rpi:iterate-outline',
		insertText: '/rpi:iterate-structure-outline',
	},
] as const

/**
 * Complete list of RPI workflow skills
 * This is the single source of truth for RPI skill metadata in the UI
 */
export const RPI_SKILLS: readonly RpiSkill[] = [
	// Research phase
	{
		name: 'rpi:create-research-questions',
		skillId: 'create-research-questions',
		label: sessionLabel('rpi:research-questions'),
		buttonText: 'proceed to research questions',
		handoff: { title: 'Write research questions', action: 'Write the research questions' },
	},
	{
		name: 'rpi:iterate-research-questions',
		skillId: 'iterate-research-questions',
		label: sessionLabel('rpi:research-questions'),
		buttonText: 'iterate research questions',
		handoff: { title: 'Revise research questions', action: 'Revise the research questions' },
	},
	{
		name: 'rpi:create-research',
		skillId: 'create-research',
		label: sessionLabel('rpi:research'),
		buttonText: 'proceed to research',
		handoff: { title: 'Research the codebase', action: 'Research the codebase' },
	},
	{
		name: 'rpi:iterate-research',
		skillId: 'iterate-research',
		label: sessionLabel('rpi:research'),
		buttonText: 'iterate research',
		handoff: { title: 'Revise research', action: 'Revise the research' },
	},
	// Design phase
	//
	// NOTE: the order of phases below is load-bearing. RPI_LABELS derives its
	// progression rank from the order labels first appear here, so phases must be
	// listed in progression order: design < design-prd < design-tdd <
	// design-system < design-program < structure.
	{
		name: 'rpi:create-design-discussion',
		skillId: 'create-design-discussion',
		label: sessionLabel('rpi:design'),
		buttonText: 'proceed to design',
		handoff: { title: 'Discuss the design', action: 'Discuss the design' },
	},
	{
		name: 'rpi:iterate-design-discussion',
		skillId: 'iterate-design-discussion',
		label: sessionLabel('rpi:design'),
		buttonText: 'iterate design',
		handoff: { title: 'Revise design', action: 'Revise the design' },
	},
	// PRD phase (optional product-focused design)
	{
		name: 'rpi:create-prd',
		skillId: 'create-prd',
		label: sessionLabel('rpi:design-prd'),
		buttonText: 'proceed to PRD',
		handoff: { title: 'Write PRD', action: 'Write the PRD' },
	},
	{
		name: 'rpi:iterate-prd',
		skillId: 'iterate-prd',
		label: sessionLabel('rpi:design-prd'),
		buttonText: 'iterate PRD',
		handoff: { title: 'Revise PRD', action: 'Revise the PRD' },
	},
	// TDD phase (optional technical design bridging PRD to implementation)
	{
		name: 'rpi:create-tdd',
		skillId: 'create-tdd',
		label: sessionLabel('rpi:design-tdd'),
		buttonText: 'proceed to TDD',
		handoff: { title: 'Write technical design', action: 'Write the technical design' },
	},
	{
		name: 'rpi:iterate-tdd',
		skillId: 'iterate-tdd',
		label: sessionLabel('rpi:design-tdd'),
		buttonText: 'iterate TDD',
		handoff: { title: 'Revise technical design', action: 'Revise the technical design' },
	},
	// System and program design phases (technical design split into two reviewed steps)
	{
		name: 'rpi:create-system-design',
		skillId: 'create-system-design',
		label: sessionLabel('rpi:design-system'),
		buttonText: 'proceed to system design',
		handoff: { title: 'Write system design', action: 'Write the system design' },
	},
	{
		name: 'rpi:iterate-system-design',
		skillId: 'iterate-system-design',
		label: sessionLabel('rpi:design-system'),
		buttonText: 'iterate system design',
		handoff: { title: 'Revise system design', action: 'Revise the system design' },
	},
	{
		name: 'rpi:create-program-design',
		skillId: 'create-program-design',
		label: sessionLabel('rpi:design-program'),
		buttonText: 'proceed to program design',
		handoff: { title: 'Write program design', action: 'Write the program design' },
	},
	{
		name: 'rpi:iterate-program-design',
		skillId: 'iterate-program-design',
		label: sessionLabel('rpi:design-program'),
		buttonText: 'iterate program design',
		handoff: { title: 'Revise program design', action: 'Revise the program design' },
	},
	// Structure phase
	{
		name: 'rpi:create-structure-outline',
		skillId: 'create-structure-outline',
		label: sessionLabel('rpi:structure'),
		buttonText: 'proceed to outline',
		handoff: { title: 'Outline the changes', action: 'Outline the changes' },
	},
	{
		name: 'rpi:iterate-structure-outline',
		skillId: 'iterate-structure-outline',
		label: sessionLabel('rpi:structure'),
		buttonText: 'iterate outline',
		handoff: { title: 'Revise outline', action: 'Revise the outline' },
	},
	// Plan phase
	{
		name: 'rpi:create-plan',
		skillId: 'create-plan',
		label: sessionLabel('rpi:plan'),
		buttonText: 'write plan',
		handoff: { title: 'Write plan', action: 'Write the plan' },
	},
	{
		name: 'rpi:iterate-plan',
		skillId: 'iterate-plan',
		label: sessionLabel('rpi:plan'),
		buttonText: 'iterate plan',
		handoff: { title: 'Revise plan', action: 'Revise the plan' },
	},
	// Implementation phase
	{
		name: 'rpi:configure-workspaces',
		skillId: 'configure-workspaces',
		label: sessionLabel('rpi:worktree-setup'),
		buttonText: 'configure workspaces',
	},
	{
		name: 'rpi:setup-worktree',
		skillId: 'setup-worktree',
		label: sessionLabel('rpi:worktree-setup'),
		buttonText: 'setup worktree',
		handoff: { title: 'Set up worktree', action: 'Set up the worktree' },
	},
	{
		name: 'rpi:implement-plan',
		skillId: 'implement-plan',
		label: sessionLabel('rpi:implementation'),
		buttonText: 'implement',
		handoff: { title: 'Implement plan', action: 'Implement the plan' },
	},
	{
		name: 'rpi:implement-outline',
		skillId: 'implement-outline',
		label: sessionLabel('rpi:implementation'),
		buttonText: 'implement from outline',
		handoff: { title: 'Implement outline', action: 'Implement the outline' },
	},
	{
		name: 'rpi:iterate-implementation',
		skillId: 'iterate-implementation',
		label: sessionLabel('rpi:implementation'),
		buttonText: 'iterate implementation',
		handoff: { title: 'Revise implementation', action: 'Revise the implementation' },
	},
	// PR phase
	{
		name: 'rpi:describe-pr',
		skillId: 'describe-pr',
		label: sessionLabel('rpi:describe-pr'),
		buttonText: 'Prepare pull request',
		handoff: { title: 'Prepare pull request', action: 'Prepare pull request' },
	},
	{
		name: 'rpi:ci-commit',
		skillId: 'ci-commit',
		label: sessionLabel('rpi:implementation'),
		buttonText: 'commit changes',
	},
	// Review phase (standalone, not part of main workflow)
	{
		name: 'rpi:review-artifact-comments',
		skillId: 'review-artifact-comments',
		label: sessionLabel('rpi:review'),
		buttonText: 'review comments',
	},
] as const

const byName = new Map(RPI_SKILLS.map((skill) => [skill.name, skill]))
const aliases = new Map<string, string>(RPI_SKILL_ALIASES.map(({ name, insertText }) => [name, insertText.slice(1)]))

export function rpiAction(name: string) {
	const skill = byName.get(aliases.get(name) ?? name)
	return skill
		? { id: skill.skillId, name: skill.name, label: skill.label, handoffTitle: skill.handoff?.title ?? null }
		: null
}

/** Only an explicit leading command selects a launch action. Mentions later in a prompt are ordinary text. */
export function rpiLaunchAction(text: string) {
	const match = /^\s*(?:\/(rpi:[a-z-]+)|use the (rpi:[a-z-]+) skill)(?=\s|$)/i.exec(text)
	const name = match?.[1] ?? match?.[2]
	const action = name ? rpiAction(name.toLowerCase()) : null
	return action && match ? { ...action, instructions: text.slice(match[0].length).trim() } : null
}

export function rpiActionFromSkillTool(toolName: string | null | undefined, input: unknown) {
	if (toolName?.toLowerCase() !== 'skill') return null
	try {
		const value: unknown = typeof input === 'string' ? JSON.parse(input) : input
		if (typeof value !== 'object' || value === null) return null
		const fields = value as { skill?: unknown; name?: unknown }
		const name = typeof fields.skill === 'string' && fields.skill ? fields.skill : fields.name
		if (typeof name !== 'string') return null
		const normalized = name.toLowerCase()
		return rpiAction(normalized.includes(':') ? normalized : `rpi:${normalized}`)
	} catch {
		return null
	}
}

export function numberedImplementationPhase(instructions: string) {
	return /^implement phase (\d+) only\b/i.exec(instructions)?.[1]
}

export function singlePhaseImplementationInstructions(phase?: string) {
	const scope = phase ? `Implement Phase ${phase} only.` : 'Implement the next incomplete phase only.'
	return `${scope} Run its checks, then stop for review.`
}

export function usesSinglePhaseImplementation(text: string) {
	const action = rpiLaunchAction(text)
	return (
		action?.label.name === 'rpi:implementation' &&
		(Boolean(numberedImplementationPhase(action.instructions)) ||
			/^implement the next incomplete phase only\b/i.test(action.instructions))
	)
}
