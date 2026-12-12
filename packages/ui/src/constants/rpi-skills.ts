import type { SessionLabel } from '../components/session-label-badge'
import type { SlashCommand } from '../components/slash-command-list'
import { PHASE_LABELS, sessionLabel } from '@humanlayer/schemas/effect/session/phase-catalog'
import { RPI_SKILLS, RPI_SKILL_ALIASES, type RpiSkill } from '@humanlayer/schemas/effect/session/rpi-action'

export { RPI_SKILLS, type RpiSkill } from '@humanlayer/schemas/effect/session/rpi-action'

/**
 * Slash commands derived from RPI skills for use with RichTextEditor
 * Names include leading slash so they display and send correctly (e.g., '/rpi:create-plan')
 * Aliases are defined separately so workflow metadata stays canonical-only.
 */
export const RPI_SLASH_COMMANDS: SlashCommand[] = [
	...RPI_SKILLS.map((skill) => ({
		name: `/${skill.name}`,
		source: 'bundled' as const,
	})),
	...RPI_SKILL_ALIASES.map((alias) => ({
		name: `/${alias.name}`,
		source: 'bundled' as const,
		insertText: alias.insertText,
	})),
]

/**
 * Every session label, ranked: the phase catalogue's progression order, with `rpi:todo`
 * first since it has no phase.
 *
 * The array index is the progression rank (ascending = more progressed): both the sidebar
 * (`getMostProgressedLabel`) and the task table (`useTaskMostProgressedLabel`) pick the
 * "furthest along" label by `RPI_LABELS.findIndex(name)`.
 * Locked in by the rank-contract test in `rpi-skills.test.ts`.
 */
export const RPI_LABELS: SessionLabel[] = [{ name: 'rpi:todo', title: 'todo' }, ...PHASE_LABELS.map(sessionLabel)]

/**
 * Button labels for next step prompts, keyed by skill ID
 */
export const NEXT_STEP_BUTTON_LABELS: Record<string, string> = Object.fromEntries(
	RPI_SKILLS.map((skill) => [skill.skillId, skill.buttonText]),
)

/**
 * Map from phase label name (e.g. 'rpi:plan') to the "create" slash command for that phase.
 * Used when clicking unstarted phase placeholders in the workflow graph.
 */
export const PHASE_LABEL_TO_SLASH_COMMAND: Record<string, string> = Object.fromEntries(
	RPI_LABELS.filter((l) => l.name !== 'rpi:todo')
		.map((label) => {
			const skill = RPI_SKILLS.find((s) => s.label.name === label.name)
			return skill ? [label.name, `/${skill.name}`] : null
		})
		.filter(Boolean) as [string, string][],
)

/**
 * Map from phase label name (e.g. 'rpi:plan') to the "iterate" slash command for that phase.
 * Used by the "Continue in New Session" button to navigate to the draft launcher with the iterate skill.
 */
export const PHASE_LABEL_TO_ITERATE_SLASH_COMMAND: Record<string, string> = Object.fromEntries(
	RPI_LABELS.filter((l) => l.name !== 'rpi:todo')
		.map((label) => {
			const skill = RPI_SKILLS.find((s) => s.label.name === label.name && s.skillId.startsWith('iterate-'))
			return skill ? [label.name, `/${skill.name}`] : null
		})
		.filter(Boolean) as [string, string][],
)

/**
 * Map from skill ID (e.g. 'create-plan') to slash command (e.g. '/rpi:create-plan').
 * Used by next step buttons to derive the slash command from nextStepType.
 */
export const SKILL_ID_TO_SLASH_COMMAND: Record<string, string> = Object.fromEntries(
	RPI_SKILLS.map((skill) => [skill.skillId, `/${skill.name}`]),
)

/**
 * Lookup map from full skill name (e.g. "rpi:create-research") to RpiSkill
 * Used by ConversationEventRow to resolve skill color at render time
 */
export const RPI_SKILL_BY_NAME = new Map<string, RpiSkill>(RPI_SKILLS.map((s) => [s.name, s]))
