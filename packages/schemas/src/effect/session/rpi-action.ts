import type { PhaseLabel } from './phase-catalog'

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
	/** Title of a hand-off to this skill ("Write PRD"). Set on every skill a workflow hands off to. */
	handoffTitle?: string
	/** The next-step card's imperative for this skill ("Write the PRD"). Set with `handoffTitle`. */
	nextStepAction?: string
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
		label: { name: 'rpi:research-questions', title: 'research-questions' },
		buttonText: 'proceed to research questions',
		handoffTitle: 'Write research questions',
		nextStepAction: 'Write the research questions',
	},
	{
		name: 'rpi:iterate-research-questions',
		skillId: 'iterate-research-questions',
		label: { name: 'rpi:research-questions', title: 'research-questions' },
		buttonText: 'iterate research questions',
		handoffTitle: 'Revise research questions',
		nextStepAction: 'Revise the research questions',
	},
	{
		name: 'rpi:create-research',
		skillId: 'create-research',
		label: { name: 'rpi:research', title: 'research' },
		buttonText: 'proceed to research',
		handoffTitle: 'Research the codebase',
		nextStepAction: 'Research the codebase',
	},
	{
		name: 'rpi:iterate-research',
		skillId: 'iterate-research',
		label: { name: 'rpi:research', title: 'research' },
		buttonText: 'iterate research',
		handoffTitle: 'Revise research',
		nextStepAction: 'Revise the research',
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
		label: { name: 'rpi:design', title: 'design' },
		buttonText: 'proceed to design',
		handoffTitle: 'Discuss the design',
		nextStepAction: 'Discuss the design',
	},
	{
		name: 'rpi:iterate-design-discussion',
		skillId: 'iterate-design-discussion',
		label: { name: 'rpi:design', title: 'design' },
		buttonText: 'iterate design',
		handoffTitle: 'Revise design',
		nextStepAction: 'Revise the design',
	},
	// PRD phase (optional product-focused design)
	{
		name: 'rpi:create-prd',
		skillId: 'create-prd',
		label: { name: 'rpi:design-prd', title: 'design-prd' },
		buttonText: 'proceed to PRD',
		handoffTitle: 'Write PRD',
		nextStepAction: 'Write the PRD',
	},
	{
		name: 'rpi:iterate-prd',
		skillId: 'iterate-prd',
		label: { name: 'rpi:design-prd', title: 'design-prd' },
		buttonText: 'iterate PRD',
		handoffTitle: 'Revise PRD',
		nextStepAction: 'Revise the PRD',
	},
	// TDD phase (optional technical design bridging PRD to implementation)
	{
		name: 'rpi:create-tdd',
		skillId: 'create-tdd',
		label: { name: 'rpi:design-tdd', title: 'design-tdd' },
		buttonText: 'proceed to TDD',
		handoffTitle: 'Write technical design',
		nextStepAction: 'Write the technical design',
	},
	{
		name: 'rpi:iterate-tdd',
		skillId: 'iterate-tdd',
		label: { name: 'rpi:design-tdd', title: 'design-tdd' },
		buttonText: 'iterate TDD',
		handoffTitle: 'Revise technical design',
		nextStepAction: 'Revise the technical design',
	},
	// System and program design phases (technical design split into two reviewed steps)
	{
		name: 'rpi:create-system-design',
		skillId: 'create-system-design',
		label: { name: 'rpi:design-system', title: 'design-system' },
		buttonText: 'proceed to system design',
		handoffTitle: 'Write system design',
		nextStepAction: 'Write the system design',
	},
	{
		name: 'rpi:iterate-system-design',
		skillId: 'iterate-system-design',
		label: { name: 'rpi:design-system', title: 'design-system' },
		buttonText: 'iterate system design',
		handoffTitle: 'Revise system design',
		nextStepAction: 'Revise the system design',
	},
	{
		name: 'rpi:create-program-design',
		skillId: 'create-program-design',
		label: { name: 'rpi:design-program', title: 'design-program' },
		buttonText: 'proceed to program design',
		handoffTitle: 'Write program design',
		nextStepAction: 'Write the program design',
	},
	{
		name: 'rpi:iterate-program-design',
		skillId: 'iterate-program-design',
		label: { name: 'rpi:design-program', title: 'design-program' },
		buttonText: 'iterate program design',
		handoffTitle: 'Revise program design',
		nextStepAction: 'Revise the program design',
	},
	// Structure phase
	{
		name: 'rpi:create-structure-outline',
		skillId: 'create-structure-outline',
		label: { name: 'rpi:structure', title: 'structure' },
		buttonText: 'proceed to outline',
		handoffTitle: 'Outline the changes',
		nextStepAction: 'Outline the changes',
	},
	{
		name: 'rpi:iterate-structure-outline',
		skillId: 'iterate-structure-outline',
		label: { name: 'rpi:structure', title: 'structure' },
		buttonText: 'iterate outline',
		handoffTitle: 'Revise outline',
		nextStepAction: 'Revise the outline',
	},
	// Plan phase
	{
		name: 'rpi:create-plan',
		skillId: 'create-plan',
		label: { name: 'rpi:plan', title: 'plan' },
		buttonText: 'write plan',
		handoffTitle: 'Write plan',
		nextStepAction: 'Write the plan',
	},
	{
		name: 'rpi:iterate-plan',
		skillId: 'iterate-plan',
		label: { name: 'rpi:plan', title: 'plan' },
		buttonText: 'iterate plan',
		handoffTitle: 'Revise plan',
		nextStepAction: 'Revise the plan',
	},
	// Implementation phase
	{
		name: 'rpi:configure-workspaces',
		skillId: 'configure-workspaces',
		label: { name: 'rpi:worktree-setup', title: 'worktree-setup' },
		buttonText: 'configure workspaces',
	},
	{
		name: 'rpi:setup-worktree',
		skillId: 'setup-worktree',
		label: { name: 'rpi:worktree-setup', title: 'worktree-setup' },
		buttonText: 'setup worktree',
		handoffTitle: 'Set up worktree',
		nextStepAction: 'Set up the worktree',
	},
	{
		name: 'rpi:implement-plan',
		skillId: 'implement-plan',
		label: { name: 'rpi:implementation', title: 'implementation' },
		buttonText: 'implement',
		handoffTitle: 'Implement plan',
		nextStepAction: 'Implement the plan',
	},
	{
		name: 'rpi:implement-outline',
		skillId: 'implement-outline',
		label: { name: 'rpi:implementation', title: 'implementation' },
		buttonText: 'implement from outline',
		handoffTitle: 'Implement outline',
		nextStepAction: 'Implement the outline',
	},
	{
		name: 'rpi:iterate-implementation',
		skillId: 'iterate-implementation',
		label: { name: 'rpi:implementation', title: 'implementation' },
		buttonText: 'iterate implementation',
		handoffTitle: 'Revise implementation',
		nextStepAction: 'Revise the implementation',
	},
	// PR phase
	{
		name: 'rpi:describe-pr',
		skillId: 'describe-pr',
		label: { name: 'rpi:describe-pr', title: 'describe-pr' },
		buttonText: 'Prepare pull request',
		handoffTitle: 'Prepare pull request',
		nextStepAction: 'Prepare pull request',
	},
	{
		name: 'rpi:ci-commit',
		skillId: 'ci-commit',
		label: { name: 'rpi:implementation', title: 'implementation' },
		buttonText: 'commit changes',
	},
	// Review phase (standalone, not part of main workflow)
	{
		name: 'rpi:review-artifact-comments',
		skillId: 'review-artifact-comments',
		label: { name: 'rpi:review', title: 'review' },
		buttonText: 'review comments',
	},
] as const

const byName = new Map(RPI_SKILLS.map((skill) => [skill.name, skill]))
const aliases = new Map<string, string>(RPI_SKILL_ALIASES.map(({ name, insertText }) => [name, insertText.slice(1)]))

export function rpiAction(name: string) {
	const skill = byName.get(aliases.get(name) ?? name)
	return skill
		? { id: skill.skillId, name: skill.name, label: skill.label, handoffTitle: skill.handoffTitle ?? null }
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
