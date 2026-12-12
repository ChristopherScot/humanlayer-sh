import { workflowCapability } from '@humanlayer/riptide-api-contract/daemon/heartbeat'
import { TASK_WORKFLOW_TYPES } from '@humanlayer/schemas/effect/taskconfiguration'
import { describe, expect, it } from 'vitest'

import { embeddedFiles } from '@/plugins/bundled-rpi-plugin'
import { bundledWorkflowCapabilities } from '@/plugins/bundled-workflows'

describe('bundledWorkflowCapabilities', () => {
	it('reports every workflow, since the bundle carries every workflow skill', () => {
		expect(bundledWorkflowCapabilities()).toEqual(TASK_WORKFLOW_TYPES.map(workflowCapability))
	})

	it('leaves out only the workflows that need a missing skill', () => {
		const { ['skills/create-system-design/SKILL.md']: _missing, ...files } = embeddedFiles
		const reported = bundledWorkflowCapabilities(files)
		expect(reported).not.toContain(workflowCapability('technical_design'))
		expect(reported).toContain(workflowCapability('prd_tdd'))
		expect(reported).toContain(workflowCapability('freeform'))
	})
})
