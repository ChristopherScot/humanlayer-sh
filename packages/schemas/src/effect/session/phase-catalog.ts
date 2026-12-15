/**
 * Every phase a session can be labelled with, in progression order, and what the product says
 * about each one. Workflows list the phases they move through (`WORKFLOWS`) and skills run them
 * (`RPI_SKILLS`); a phase's names, stage and document live here, once. Adding a phase is an entry
 * here: the compiler and the tests name every list that still needs it.
 */

/** The stage of the work a phase belongs to. The board shows one column per stage. */
export type PhaseStage = 'research-design' | 'planning' | 'implementation' | 'review'

/**
 * What a person calls the phase. Each name is written out, not derived from another: a screen may
 * restyle a name (capitalise it), never reword it.
 */
export interface PhaseNames {
	/** The short title, as in the workflow graph and the minimalist chapter heading. */
	readonly short: string
	/** The phase as the step auto-advance moves to: "auto advance to <advanceTarget>". */
	readonly advanceTarget: string
	/** The title of a session auto-advance launches into the phase. */
	readonly launch: string
}

/**
 * How the product treats a phase's document, by its role:
 * - design: reviewed before anything is built, and may hold open design questions;
 * - outline: reviewed before anything is built;
 * - record: kept for reference.
 */
export type PhaseDocument =
	| {
			/** Frontmatter `type` the phase's skills write. */
			readonly type: string
			readonly role: 'design'
			/** What the artifact list calls documents of this type. */
			readonly label: string
			/**
			 * listed: the document lists its open questions, and once none remain the daemon points the
			 * agent at the skill's resolved template. asked: the skill asks its questions in conversation
			 * and needs no such pointer.
			 */
			readonly openQuestions: 'listed' | 'asked'
	  }
	| { readonly type: string; readonly role: 'outline' | 'record'; readonly label: string }

interface PhaseDefinition {
	readonly names: PhaseNames
	readonly stage: PhaseStage
	readonly document?: PhaseDocument
}

const PHASES = {
	'rpi:research-questions': {
		names: { short: 'questions', advanceTarget: 'research questions', launch: 'Research Questions' },
		stage: 'research-design',
		document: { type: 'research-questions', role: 'record', label: 'Research Questions' },
	},
	'rpi:research': {
		names: { short: 'research', advanceTarget: 'research', launch: 'Research' },
		stage: 'research-design',
		document: { type: 'research', role: 'record', label: 'Research' },
	},
	'rpi:design': {
		names: { short: 'design', advanceTarget: 'design', launch: 'Design Discussion' },
		stage: 'research-design',
		document: { type: 'design-discussion', role: 'design', label: 'Design Discussion', openQuestions: 'listed' },
	},
	'rpi:design-prd': {
		names: { short: 'PRD', advanceTarget: 'PRD', launch: 'Product Requirements Doc' },
		stage: 'research-design',
		document: { type: 'design-prd', role: 'design', label: 'PRD', openQuestions: 'asked' },
	},
	'rpi:design-tdd': {
		names: { short: 'TDD', advanceTarget: 'TDD', launch: 'Technical Design Doc' },
		stage: 'research-design',
		document: { type: 'design-tdd', role: 'design', label: 'TDD', openQuestions: 'asked' },
	},
	'rpi:design-system': {
		names: { short: 'system design', advanceTarget: 'system design', launch: 'System Design' },
		stage: 'research-design',
		document: { type: 'design-system', role: 'design', label: 'System Design', openQuestions: 'asked' },
	},
	'rpi:design-program': {
		names: { short: 'program design', advanceTarget: 'program design', launch: 'Program Design' },
		stage: 'research-design',
		document: { type: 'design-program', role: 'design', label: 'Program Design', openQuestions: 'asked' },
	},
	'rpi:structure': {
		names: { short: 'outline', advanceTarget: 'structure outline', launch: 'Structure Outline' },
		stage: 'planning',
		document: { type: 'structure-outline', role: 'outline', label: 'Outline' },
	},
	'rpi:plan': {
		names: { short: 'plan', advanceTarget: 'plan', launch: 'Plan' },
		stage: 'planning',
		document: { type: 'plan', role: 'record', label: 'Plan' },
	},
	'rpi:worktree-setup': {
		names: { short: 'worktree', advanceTarget: 'worktree setup', launch: 'Worktree Setup' },
		stage: 'implementation',
	},
	'rpi:implementation': {
		names: { short: 'implement', advanceTarget: 'implementation', launch: 'Implementation' },
		stage: 'implementation',
	},
	'rpi:describe-pr': {
		names: { short: 'PR', advanceTarget: 'PR description', launch: 'Describe PR' },
		stage: 'review',
		document: { type: 'pr-description', role: 'record', label: 'PR Description' },
	},
	'rpi:review': {
		names: { short: 'review', advanceTarget: 'review', launch: 'Review' },
		stage: 'review',
	},
} as const satisfies Record<`rpi:${string}`, PhaseDefinition>

export type PhaseLabel = keyof typeof PHASES

/** Every phase label, in progression order. */
export const PHASE_LABELS = Object.keys(PHASES) as readonly PhaseLabel[]

export function isPhaseLabel(value: unknown): value is PhaseLabel {
	return typeof value === 'string' && Object.hasOwn(PHASES, value)
}

function phase(label: string): PhaseDefinition | undefined {
	return isPhaseLabel(label) ? PHASES[label] : undefined
}

/**
 * What a person calls the phase. A label this build does not know, stored by an older or newer
 * one, is called by its bare name.
 */
export function phaseNames(label: string): PhaseNames {
	const known = phase(label)?.names
	if (known) return known
	const bare = label.replace(/^rpi:/, '')
	return { short: bare, advanceTarget: bare, launch: bare }
}

/** The label as a session carries it: its name and its bare name as the title. */
export function sessionLabel(label: PhaseLabel) {
	return { name: label, title: label.slice('rpi:'.length) }
}

/** The stage the phase belongs to, or null for a label this build does not know. */
export function phaseStage(label: string): PhaseStage | null {
	return phase(label)?.stage ?? null
}

type DocumentOf<L extends PhaseLabel> = (typeof PHASES)[L] extends { document: infer D } ? D : never
type Documents = { [L in PhaseLabel]: DocumentOf<L> }[PhaseLabel]

/** Frontmatter type of a design document: reviewed before anything is built, may hold open questions. */
export type DesignDocumentType = Extract<Documents, { role: 'design' }>['type']
/** Frontmatter type of a design document that lists its open questions. */
export type QuestionListingDocumentType = Extract<Documents, { openQuestions: 'listed' }>['type']
/** Frontmatter type of a document a person reviews before anything is built: a design or the outline. */
export type ReviewDocumentType = Extract<Documents, { role: 'design' | 'outline' }>['type']

/** Every document a phase writes, in progression order. */
export const PHASE_DOCUMENTS: readonly PhaseDocument[] = PHASE_LABELS.flatMap((label) => {
	const document = phase(label)?.document
	return document ? [document] : []
})

/** Labels of the phases that write a design document. */
export const DESIGN_PHASE_LABELS: readonly PhaseLabel[] = PHASE_LABELS.filter(
	(label) => phase(label)?.document?.role === 'design',
)

/** Every review document type, in progression order. */
export const REVIEW_DOCUMENT_TYPES = PHASE_DOCUMENTS.filter(
	(document) => document.role === 'design' || document.role === 'outline',
).map((document) => document.type) as readonly ReviewDocumentType[]

export function isDesignDocumentType(type: unknown): type is DesignDocumentType {
	return PHASE_DOCUMENTS.some((document) => document.role === 'design' && document.type === type)
}

export function isReviewDocumentType(type: unknown): type is ReviewDocumentType {
	return (REVIEW_DOCUMENT_TYPES as readonly unknown[]).includes(type)
}

/** Whether a design document lists its open questions (see `PhaseDocument`'s `openQuestions`). */
export function listsOpenQuestions(type: unknown): type is QuestionListingDocumentType {
	return PHASE_DOCUMENTS.some(
		(document) => document.role === 'design' && document.type === type && document.openQuestions === 'listed',
	)
}

/** Frontmatter type of the document the phase writes, or null when it writes none. */
export function phaseDocumentType(label: string): string | null {
	return phase(label)?.document?.type ?? null
}
