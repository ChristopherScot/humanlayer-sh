import { describe, expect, test } from 'vitest'

import { useTaskSettingsStore } from '@/hooks/stores/taskSettingsStore'

const migrate = useTaskSettingsStore.persist.getOptions().migrate!
const savedOn = {
	autoAdvanceResearchToDesign: true,
	autoAdvanceStructureOutlineToPR: true,
	autoAdvanceImplementationToPR: true,
}

describe('task settings migration', () => {
	test('turns saved auto-advance switches off once, when moving to version 1', async () => {
		expect(await migrate(savedOn, 0)).toMatchObject({
			autoAdvanceResearchToDesign: false,
			autoAdvanceStructureOutlineToPR: false,
			autoAdvanceImplementationToPR: false,
		})
	})

	test('keeps switches chosen after that', async () => {
		expect(await migrate(savedOn, 1)).toMatchObject(savedOn)
	})
})
