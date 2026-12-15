import type { OnlineHost } from '@humanlayer/db/tables/online-hosts'
import type { TaskWorkflowType } from '@humanlayer/schemas/effect/taskconfiguration'

import { hostRunsWorkflow } from '@/lib/daemon-version'
import { hostCopyName, type HostLaunchTarget } from '@/lib/host-state'

/** A host as workflow copy needs it: its name, and what its daemon last reported (null before any report). */
export type WorkflowHost = Pick<HostLaunchTarget, 'isLocal' | 'hostLabel'> & {
	daemon: Pick<OnlineHost, 'capabilities'> | null
}

/**
 * Why the host can't run the workflow, as an instruction; null when it can, or when no daemon has
 * reported from it yet (the launch waits for the host anyway).
 */
export function workflowUnavailableReason(host: WorkflowHost | null, workflow: TaskWorkflowType): string | null {
	if (!host?.daemon || hostRunsWorkflow(host.daemon, workflow)) return null
	return `Update the daemon on ${hostCopyName(host)} to use this workflow`
}

/**
 * A workflow as a menu offers it for the host. One the host can't run says why and can't be picked;
 * if it is already the choice it stays selected, still saying why.
 */
export function workflowChoice(host: WorkflowHost | null, workflow: TaskWorkflowType, selected: boolean) {
	const unavailableReason = workflowUnavailableReason(host, workflow)
	return { unavailableReason, disabled: unavailableReason !== null && !selected }
}
