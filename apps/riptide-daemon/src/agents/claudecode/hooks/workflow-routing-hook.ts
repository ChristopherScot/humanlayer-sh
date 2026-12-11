import type { HookCallback, HookInput, HookJSONOutput } from '@anthropic-ai/claude-agent-sdk'
import { rpiAction } from '@humanlayer/schemas/effect/session/rpi-action'
import { workflowRedirect } from '@humanlayer/schemas/effect/session/workflow-progression'
import type { TaskWorkflowType, WorktreeTiming } from '@humanlayer/schemas/effect/taskconfiguration'

export function getWorkflowRoutingSkillName(toolName: string, toolInput: unknown): string | null {
	if (toolName !== 'Skill' && toolName !== 'skill') return null
	if (typeof toolInput === 'object' && toolInput !== null) {
		const input = toolInput as { name?: string; skill?: string }
		return input.skill || input.name || null
	}
	return null
}

/**
 * The outline skills (create- and iterate-structure-outline SKILL.md) pick their implement template
 * when hook context contains this sentence, so rewording it means rewording them. A test checks both.
 */
export const OUTLINE_IMPLEMENT_HINT = 'The next workflow step is /rpi:implement-outline'

const outlineResponseInstructions = `- After creating a new outline, include this next step.
- When revising an existing outline, describe the changes without repeating the next step.
- If the user explicitly asks what to do next, provide this next step.
- Loading the skill again is not a reason to repeat the suggestion.`

// Workflow-type-independent routing rules. These are consulted before the per-workflow_type
// map, so they fire regardless of the task's workflow_type (including oneshot, freeform, and null).
const skillRoutingRules: Array<{
	skills: string[]
	contextByTiming: Record<WorktreeTiming, string | null>
}> = [
	{
		skills: ['rpi:create-structure-outline', 'rpi:iterate-structure-outline'],
		contextByTiming: {
			later: `The next workflow step is /rpi:setup-worktree to set up a git worktree before implementation.

${outlineResponseInstructions}

for example:

\`\`\`text
/rpi:setup-worktree
\`\`\``,
			now: `${OUTLINE_IMPLEMENT_HINT} to implement directly from the outline.

${outlineResponseInstructions}

for example:

\`\`\`text
/rpi:implement-outline
\`\`\``,
			never: `${OUTLINE_IMPLEMENT_HINT} to implement directly from the outline.

${outlineResponseInstructions}

for example:

\`\`\`text
/rpi:implement-outline
\`\`\``,
		},
	},
]

// Timing rules a skill's own template cannot know. Hand-offs that differ by workflow come from the
// workflow table instead (see workflowRedirectContext).
const workflowRoutingContextRules: Partial<
	Record<TaskWorkflowType, Array<{ skills: string[]; contextByTiming: Record<WorktreeTiming, string | null> }>>
> = {
	rpi: [
		{
			skills: ['rpi:create-plan', 'rpi:iterate-plan'],
			contextByTiming: {
				later: null,
				now: `This task does not need a deferred worktree setup session. When you finish the implementation plan, suggest /rpi:implement-plan as the next step.

for example:

\`\`\`text
/rpi:implement-plan
\`\`\``,
				never: `This task does not need a deferred worktree setup session. When you finish the implementation plan, suggest /rpi:implement-plan as the next step.

for example:

\`\`\`text
/rpi:implement-plan
\`\`\``,
			},
		},
	],
}

export function getWorkflowRoutingContext(
	workflowType: TaskWorkflowType | null,
	worktreeTiming: WorktreeTiming | null,
	skillName: string | null,
	isInWorktree = false,
): string | null {
	if (!skillName) return null

	// A session already running inside a worktree has nothing to set up, so it routes
	// straight to implementation regardless of the task's configured timing.
	const timing = isInWorktree ? 'now' : (worktreeTiming ?? 'later')

	const skillRule = skillRoutingRules.find((candidate) => candidate.skills.includes(skillName))
	if (skillRule) return skillRule.contextByTiming[timing] ?? null

	if (!workflowType) return null

	const rule = workflowRoutingContextRules[workflowType]?.find((candidate) => candidate.skills.includes(skillName))
	if (rule) return rule.contextByTiming[timing] ?? null

	return workflowRedirectContext(workflowType, timing, skillName)
}

/**
 * Tell the agent where this task's workflow goes next when that differs from the step the skill's
 * template suggests, e.g. research hands off to a PRD in the PRD / TDD workflow.
 */
function workflowRedirectContext(workflowType: TaskWorkflowType, timing: WorktreeTiming, skillName: string) {
	const action = rpiAction(skillName.includes(':') ? skillName.toLowerCase() : `rpi:${skillName.toLowerCase()}`)
	const phase = action?.label.name.slice('rpi:'.length)
	const next = phase ? workflowRedirect(workflowType, phase, timing) : null
	if (!next) return null
	return `This task's workflow continues with /rpi:${next}, not the next step named in the skill's final answer template. When you finish, suggest /rpi:${next} as the next step instead.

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
