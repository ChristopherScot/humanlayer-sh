import type { HookCallback, HookInput, HookJSONOutput } from '@anthropic-ai/claude-agent-sdk'
import { rpiAction } from '@humanlayer/schemas/effect/session/rpi-action'
import { workflowRedirect } from '@humanlayer/schemas/effect/session/workflow-progression'
import type { TaskWorkflowType, WorktreeTiming } from '@humanlayer/schemas/effect/taskconfiguration'

/**
 * The skill a Claude Code or CodeLayer Skill tool call loaded. Both agents may name an RPI skill
 * without its plugin prefix, so a bare name counts as the RPI skill.
 */
export function getWorkflowRoutingSkillName(toolName: string, toolInput: unknown): string | null {
	if (toolName !== 'Skill' && toolName !== 'skill') return null
	if (typeof toolInput !== 'object' || toolInput === null) return null
	const input = toolInput as { name?: string; skill?: string }
	const name = (input.skill || input.name)?.toLowerCase()
	if (!name) return null
	return name.includes(':') ? name : `rpi:${name}`
}

/**
 * The sentence that names the next workflow step in hook context. The outline and plan skills pick
 * the template for implementing without worktree setup when hook context contains it for their
 * implement skill, so rewording it means rewording them. A test checks every such skill.
 */
export function nextStepHint(action: string) {
	return `The next workflow step is /rpi:${action}`
}

/** Hook context for a loaded skill, named with its plugin prefix (`rpi:create-plan`), or null. */
export function getWorkflowRoutingContext(
	workflowType: TaskWorkflowType | null,
	worktreeTiming: WorktreeTiming | null,
	skillName: string | null,
	isInWorktree = false,
): string | null {
	const action = skillName ? rpiAction(skillName.toLowerCase()) : null
	if (!action) return null

	// A session already running inside a worktree has nothing to set up, so it routes
	// straight to implementation regardless of the task's configured timing.
	const timing = isInWorktree ? 'now' : worktreeTiming
	const next = workflowRedirect(workflowType, action.label.name.slice('rpi:'.length), timing)
	return next ? redirectContext(next) : null
}

/**
 * Tell the agent where this task goes next when that differs from the step the skill's template
 * suggests: research hands off to a PRD in the PRD / TDD workflow, and the outline goes straight to
 * implementation when the task sets no worktree up.
 */
function redirectContext(next: string) {
	return `${nextStepHint(next)}, not the step named in the skill's final answer template.
- When you finish the skill's work, suggest /rpi:${next} as the next step.
- If the user asks for more changes after that, describe them without repeating the next step.
- If the user asks what to do next, give this next step.
- Loading the skill again is not a reason to repeat the suggestion.

for example:

\`\`\`text
/rpi:${next}
\`\`\``
}

export function createWorkflowRoutingHook(
	workflowType: TaskWorkflowType | null,
	worktreeTiming: WorktreeTiming | null = null,
	isInWorktree = false,
): HookCallback {
	return async (
		input: HookInput,
		_toolUseID: string | undefined,
		_options: { signal: AbortSignal },
	): Promise<HookJSONOutput> => {
		if (input.hook_event_name !== 'PostToolUse') {
			return { continue: true }
		}

		const toolName = (input as { tool_name?: string }).tool_name ?? ''
		const skillName = getWorkflowRoutingSkillName(toolName, input.tool_input)
		const additionalContext = getWorkflowRoutingContext(workflowType, worktreeTiming, skillName, isInWorktree)

		if (!additionalContext) {
			return { continue: true }
		}

		return {
			continue: true,
			hookSpecificOutput: {
				hookEventName: 'PostToolUse',
				additionalContext,
			},
		}
	}
}
