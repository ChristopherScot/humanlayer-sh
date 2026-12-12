import { describe, expect, it } from 'vitest'

import {
	DESIGN_PHASE_LABELS,
	isDesignDocumentType,
	isReviewDocumentType,
	listsOpenQuestions,
	PHASE_DOCUMENTS,
	PHASE_LABELS,
	phaseNames,
	phaseStage,
	REVIEW_DOCUMENT_TYPES,
} from '../src/effect/session/phase-catalog'
import { RPI_SKILLS } from '../src/effect/session/rpi-action'
import { WORKFLOW_ACTIONS, workflowPhases } from '../src/effect/session/workflow-progression'
import { TASK_WORKFLOW_TYPES } from '../src/effect/taskconfiguration'

const skillsById = new Map(RPI_SKILLS.map((skill) => [skill.skillId, skill]))

describe('the phase catalogue', () => {
	it('lists phases in the order skills rank their labels', () => {
		expect(PHASE_LABELS).toEqual([...new Set(RPI_SKILLS.map((skill) => skill.label.name))])
	})

	it('knows every phase a workflow moves through', () => {
		for (const workflow of TASK_WORKFLOW_TYPES) {
			for (const { label } of workflowPhases(workflow)) expect(phaseStage(label), label).not.toBeNull()
		}
	})

	it('calls a label it does not know by its bare name', () => {
		expect(phaseNames('rpi:future-phase')).toEqual({
			short: 'future-phase',
			handoff: 'future-phase',
			launch: 'future-phase',
		})
		expect(phaseStage('rpi:future-phase')).toBeNull()
	})
})

describe.each(WORKFLOW_ACTIONS)('hand-offs to %s', (action) => {
	it('have a title and a next-step action', () => {
		const skill = skillsById.get(action)
		expect(skill?.handoffTitle).toBeTruthy()
		expect(skill?.nextStepAction).toBeTruthy()
	})
})

describe('phase documents', () => {
	it('have one type each', () => {
		const types = PHASE_DOCUMENTS.map((document) => document.type)
		expect(new Set(types).size).toBe(types.length)
	})

	it('review the designs and the outline', () => {
		const designs = PHASE_DOCUMENTS.filter((document) => document.role === 'design').map(
			(document) => document.type,
		)
		expect(REVIEW_DOCUMENT_TYPES).toEqual([...designs, 'structure-outline'])
		for (const type of designs) {
			expect(isDesignDocumentType(type)).toBe(true)
			expect(isReviewDocumentType(type)).toBe(true)
		}
		expect(isDesignDocumentType('structure-outline')).toBe(false)
		expect(isReviewDocumentType('research')).toBe(false)
	})

	it('come from the design phases', () => {
		expect(DESIGN_PHASE_LABELS).toHaveLength(
			PHASE_DOCUMENTS.filter((document) => document.role === 'design').length,
		)
		expect(DESIGN_PHASE_LABELS).toContain('rpi:design')
	})

	it('list open questions only where the skill does not ask them', () => {
		expect(listsOpenQuestions('design-discussion')).toBe(true)
		expect(listsOpenQuestions('design-prd')).toBe(false)
		expect(listsOpenQuestions('structure-outline')).toBe(false)
		expect(listsOpenQuestions(undefined)).toBe(false)
	})
})
