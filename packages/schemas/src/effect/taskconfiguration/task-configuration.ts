import * as Schema from 'effect/Schema'

import { WORKFLOWS } from '../session/workflow-progression'

export const TASK_WORKFLOW_TYPES = [
	'rpi',
	'outline_only',
	'prd_tdd',
	'technical_design',
	'oneshot',
	'freeform',
] as const
export const TaskWorkflowType = Schema.Literals(TASK_WORKFLOW_TYPES)
export type TaskWorkflowType = typeof TaskWorkflowType.Type

export function isStructuredTaskWorkflow(workflowType: TaskWorkflowType): boolean {
	return WORKFLOWS[workflowType]?.structured === true
}

export const RESOLVED_TASK_WORKFLOW_TYPES = [
	'outline_only',
	'prd_tdd',
	'technical_design',
	'oneshot',
	'freeform',
] as const
export const ResolvedTaskWorkflowType = Schema.Literals(RESOLVED_TASK_WORKFLOW_TYPES)
export type ResolvedTaskWorkflowType = typeof ResolvedTaskWorkflowType.Type

export const WORKTREE_TIMINGS = ['now', 'later', 'never'] as const
export const WorktreeTiming = Schema.Literals(WORKTREE_TIMINGS)
export type WorktreeTiming = typeof WorktreeTiming.Type

export const ResolvedTaskWorkflow = Schema.Struct({
	workflowType: ResolvedTaskWorkflowType,
	autoAdvance: Schema.Boolean,
})
export interface ResolvedTaskWorkflow extends Schema.Schema.Type<typeof ResolvedTaskWorkflow> {}

export const TaskAutoAdvanceFlags = Schema.Struct({
	autoAdvanceQuestionsToResearch: Schema.Boolean,
	autoAdvanceResearchToDesign: Schema.Boolean,
	autoAdvancePlanToWorktree: Schema.Boolean,
	autoAdvanceWorktreeToImplementation: Schema.Boolean,
	autoAdvanceImplementationToPr: Schema.Boolean,
})
export interface TaskAutoAdvanceFlags extends Schema.Schema.Type<typeof TaskAutoAdvanceFlags> {}
