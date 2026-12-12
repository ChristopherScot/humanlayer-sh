import type { HookCallback, HookInput, HookJSONOutput } from '@anthropic-ai/claude-agent-sdk'
import { type rpiAction, rpiActionFromSkillTool } from '@humanlayer/schemas/effect/session/rpi-action'
import { workflowRedirect } from '@humanlayer/schemas/effect/session/workflow-progression'
import type { TaskWorkflowType, WorktreeTiming } from '@humanlayer/schemas/effect/taskconfiguration'

type RpiAction = NonNullable<ReturnType<typeof rpiAction>>

/**
 * The sentence that names the next workflow step in hook context. The outline and plan skills pick
 * the template for implementing without worktree setup when hook context contains it for their
 * implement skill, so rewording it means rewording them. A test checks every such skill.
 */
export function nextStepHint(action: string) {
	return `The next workflow step is /rpi:${action}`
}

/** Hook context for the RPI skill a tool call loaded, or null when the task needs no redirect. */
export function getWorkflowRoutingContext(
	workflowType: TaskWorkflowType | null,
	worktreeTiming: WorktreeTiming | null,
	action: RpiAction | null,
	isInWorktree = false,
): string | null {
	if (!action) return null

	// A session already running inside a worktree has nothing to set up, so it routes
	// straight to implementation regardless of the task's configured timing.
	const timing = isInWorktree ? 'now' : worktreeTiming
	const next = workflowRedirect(workflowType, action.label.name, timing)
	return next ? redirectContext(next) : null
}

/**
 * Tell the agent where this task goes next when that differs from the step the skill's template
 * suggests: research hands off to a PRD in the PRD / TDD workflow, and the outline goes straight to
 * implementation when the task sets no worktree up.
 */
function redirectContext(next: string) {
	return `${nextStepHint(next)}. If the skill's final answer template names a different step, suggest this one instead.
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
		const action = rpiActionFromSkillTool(toolName, input.tool_input)
		const additionalContext = getWorkflowRoutingContext(workflowType, worktreeTiming, action, isInWorktree)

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
