import { nextPhaseLabel, WORKFLOWS } from '@humanlayer/schemas/effect/session/workflow-progression'
import {
	isStructuredTaskWorkflow,
	type ResolvedTaskWorkflow,
	type ResolvedTaskWorkflowType,
	type TaskAutoAdvanceFlags,
	type WorktreeTiming,
} from '@humanlayer/schemas/effect/taskconfiguration'
import type { AutoAdvanceEdge } from '@humanlayer/ui/components/workflow-graph'

export type WorkflowSelectorPresentation = 'named' | 'task-size'

export interface LauncherWorkflowOption<T extends string = string> {
	value: T
	label: string
	description: string
	/** The workflow this choice launches, with its default auto-advance. */
	workflow: ResolvedTaskWorkflow
}

export const NAMED_WORKFLOW_OPTIONS = [
	{
		value: 'rpi',
		label: WORKFLOWS.outline_only.displayName,
		description: 'Research, design, outline, implement, and prepare the pull request',
		workflow: { workflowType: 'outline_only', autoAdvance: false },
	},
	{
		value: 'prd-tdd',
		label: WORKFLOWS.prd_tdd.displayName,
		description: 'Define product requirements and technical design before implementation',
		workflow: { workflowType: 'prd_tdd', autoAdvance: false },
	},
	{
		value: 'technical-design',
		label: WORKFLOWS.technical_design.displayName,
		description: 'Research, then review the system design and program design before the outline',
		workflow: { workflowType: 'technical_design', autoAdvance: false },
	},
	{
		value: 'freeform',
		label: WORKFLOWS.freeform.displayName,
		description: 'Start direct work from the prompt without a guided workflow',
		workflow: { workflowType: 'freeform', autoAdvance: false },
	},
] as const satisfies readonly LauncherWorkflowOption[]

export const TASK_SIZE_WORKFLOW_OPTIONS = [
	{
		value: 'small',
		label: 'Small',
		description: 'Jump to implementation and prepare a pull request',
		workflow: { workflowType: 'freeform', autoAdvance: false },
	},
	{
		value: 'medium',
		label: 'Medium',
		description: 'Research and outline the work before implementation',
		workflow: { workflowType: 'outline_only', autoAdvance: false },
	},
	{
		value: 'large',
		label: 'Large',
		description: 'Define product and technical design before implementation',
		workflow: { workflowType: 'prd_tdd', autoAdvance: false },
	},
	{
		value: 'exploratory',
		label: 'Exploratory',
		description: 'Investigate directly without expecting a pull request',
		workflow: { workflowType: 'oneshot', autoAdvance: false },
	},
] as const satisfies readonly LauncherWorkflowOption[]

export type NamedWorkflowChoice = (typeof NAMED_WORKFLOW_OPTIONS)[number]['value']
export type TaskSizeWorkflowChoice = (typeof TASK_SIZE_WORKFLOW_OPTIONS)[number]['value']
export type WorkflowSelectorChoice = NamedWorkflowChoice | TaskSizeWorkflowChoice

const ALL_OPTIONS: readonly LauncherWorkflowOption<WorkflowSelectorChoice>[] = [
	...NAMED_WORKFLOW_OPTIONS,
	...TASK_SIZE_WORKFLOW_OPTIONS,
]

export const DEFAULT_RESOLVED_TASK_WORKFLOW: Readonly<ResolvedTaskWorkflow> = NAMED_WORKFLOW_OPTIONS[0].workflow

export function resolveTaskWorkflow(choice: WorkflowSelectorChoice): ResolvedTaskWorkflow {
	const option = ALL_OPTIONS.find((candidate) => candidate.value === choice) ?? NAMED_WORKFLOW_OPTIONS[0]
	return option.workflow
}

/** The choice that shows a task's workflow. Oneshot has no named choice and shows as freeform. */
export function workflowChoiceForResolved(
	presentation: WorkflowSelectorPresentation,
	workflow: ResolvedTaskWorkflow,
): WorkflowSelectorChoice {
	const options: readonly LauncherWorkflowOption<WorkflowSelectorChoice>[] =
		presentation === 'task-size' ? TASK_SIZE_WORKFLOW_OPTIONS : NAMED_WORKFLOW_OPTIONS
	return options.find((option) => option.workflow.workflowType === workflow.workflowType)?.value ?? 'freeform'
}

export function workflowLabel(workflow: ResolvedTaskWorkflow): string {
	if (workflow.workflowType === 'oneshot') return workflow.autoAdvance ? 'Small' : 'Exploratory'
	return (
		NAMED_WORKFLOW_OPTIONS.find((option) => option.workflow.workflowType === workflow.workflowType)?.label ??
		workflow.workflowType
	)
}

export type WorkflowAutoAdvanceMemory = Partial<Record<ResolvedTaskWorkflowType, boolean>>

export function selectTaskWorkflow(
	current: ResolvedTaskWorkflow,
	choice: WorkflowSelectorChoice,
	memory: WorkflowAutoAdvanceMemory,
): { workflow: ResolvedTaskWorkflow; memory: WorkflowAutoAdvanceMemory } {
	const resolved = resolveTaskWorkflow(choice)
	const nextMemory = { ...memory, [current.workflowType]: current.autoAdvance }
	const choiceFixesAutoAdvance = choice === 'exploratory'
	const remembered = nextMemory[resolved.workflowType]
	const autoAdvance = choiceFixesAutoAdvance || remembered === undefined ? resolved.autoAdvance : remembered
	return {
		workflow: { workflowType: resolved.workflowType, autoAdvance },
		memory: { ...nextMemory, [resolved.workflowType]: autoAdvance },
	}
}

export function projectTaskAutoAdvanceFlags(
	workflow: ResolvedTaskWorkflow,
	worktreeTiming: WorktreeTiming,
): TaskAutoAdvanceFlags {
	const guided = isStructuredTaskWorkflow(workflow.workflowType)
	return {
		autoAdvanceQuestionsToResearch: workflow.autoAdvance && guided,
		autoAdvanceResearchToDesign: workflow.autoAdvance && guided,
		autoAdvancePlanToWorktree: false,
		autoAdvanceWorktreeToImplementation: workflow.autoAdvance && guided && worktreeTiming === 'later',
		autoAdvanceImplementationToPr: workflow.autoAdvance && !guided,
	}
}

export function getLauncherWorkflowAutoAdvanceEdges(
	workflow: ResolvedTaskWorkflow,
	worktreeTiming: WorktreeTiming,
): AutoAdvanceEdge[] {
	const flags = projectTaskAutoAdvanceFlags(workflow, worktreeTiming)
	const edges: AutoAdvanceEdge[] = []
	if (flags.autoAdvanceQuestionsToResearch) {
		edges.push({ fromLabel: 'rpi:research-questions', toLabel: 'rpi:research' })
	}
	if (flags.autoAdvanceResearchToDesign) {
		const toLabel = nextPhaseLabel(workflow.workflowType, 'rpi:research', worktreeTiming)
		if (toLabel) edges.push({ fromLabel: 'rpi:research', toLabel })
	}
	if (flags.autoAdvanceWorktreeToImplementation) {
		edges.push({ fromLabel: 'rpi:worktree-setup', toLabel: 'rpi:implementation' })
	}
	if (flags.autoAdvanceImplementationToPr) {
		edges.push({ fromLabel: 'rpi:implementation', toLabel: 'rpi:describe-pr' })
	}
	return edges
}
