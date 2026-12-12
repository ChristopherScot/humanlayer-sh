import { workflowCapability } from '@humanlayer/riptide-api-contract/daemon/heartbeat'
import { workflowSkills } from '@humanlayer/schemas/effect/session/workflow-progression'
import { TASK_WORKFLOW_TYPES } from '@humanlayer/schemas/effect/taskconfiguration'

import { embeddedFiles } from './bundled-rpi-plugin'

/**
 * The workflows this daemon can run, as heartbeat capabilities: those whose every skill the bundled
 * RPI plugin carries. The app offers a host only the workflows its daemon reports.
 */
export function bundledWorkflowCapabilities(files: Readonly<Record<string, unknown>> = embeddedFiles): string[] {
	return TASK_WORKFLOW_TYPES.filter((workflow) =>
		workflowSkills(workflow).every((skill) => Object.hasOwn(files, `skills/${skill}/SKILL.md`)),
	).map(workflowCapability)
}
