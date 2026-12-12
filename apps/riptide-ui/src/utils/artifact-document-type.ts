/**
 * Grouping of artifacts by the `type` field of their YAML frontmatter
 * (research, plan, structure-outline, …) as written by the rpi skills.
 */

import { PHASE_DOCUMENTS } from '@humanlayer/schemas/effect/session/phase-catalog'

/** Known document types in reverse RPI workflow order (latest documents first), then tickets. */
const KNOWN_DOCUMENTS = [...PHASE_DOCUMENTS].reverse().concat({ type: 'ticket', role: 'record', label: 'Ticket' })

/** Reverse RPI workflow order; unknown types sort after these, untyped artifacts last. */
const DOCUMENT_TYPE_ORDER = KNOWN_DOCUMENTS.map((document) => document.type)

const KNOWN_DOCUMENT_TYPE_LABELS = new Map(KNOWN_DOCUMENTS.map((document) => [document.type, document.label]))

export const UNTYPED_DOCUMENT_LABEL = 'Other'

/**
 * Extract the frontmatter `type` from an artifact's frontmatter value.
 * Accepts both parsed objects and JSON-string values (drizzle double-serializes
 * JSONB in some sync paths).
 */
export function getArtifactDocumentType(frontmatter: unknown): string | null {
	let value = frontmatter
	if (typeof value === 'string') {
		try {
			value = JSON.parse(value)
		} catch {
			return null
		}
	}
	if (!value || typeof value !== 'object') return null
	const type = (value as Record<string, unknown>).type
	return typeof type === 'string' && type.length > 0 ? type : null
}

export function documentTypeLabel(type: string | null): string {
	if (!type) return UNTYPED_DOCUMENT_LABEL
	return (
		KNOWN_DOCUMENT_TYPE_LABELS.get(type) ??
		type
			.split('-')
			.map((word) => word.charAt(0).toUpperCase() + word.slice(1))
			.join(' ')
	)
}

export interface DocumentTypeGroup<T> {
	type: string | null
	label: string
	items: T[]
}

/**
 * Group artifacts by frontmatter document type, in reverse RPI workflow order
 * (pr-description → plan → … → ticket), then unknown types alphabetically,
 * with untyped artifacts last.
 */
export function groupArtifactsByDocumentType<T extends { frontmatterType?: string | null }>(
	artifacts: T[],
): DocumentTypeGroup<T>[] {
	const byType = new Map<string | null, T[]>()
	for (const artifact of artifacts) {
		const type = artifact.frontmatterType ?? null
		const items = byType.get(type) ?? []
		items.push(artifact)
		byType.set(type, items)
	}

	const types = [...byType.keys()].filter((type): type is string => type !== null)
	types.sort((a, b) => {
		const aIndex = DOCUMENT_TYPE_ORDER.indexOf(a)
		const bIndex = DOCUMENT_TYPE_ORDER.indexOf(b)
		if (aIndex !== -1 && bIndex !== -1) return aIndex - bIndex
		if (aIndex !== -1) return -1
		if (bIndex !== -1) return 1
		return a.localeCompare(b)
	})

	const groups: DocumentTypeGroup<T>[] = types.map((type) => ({
		type,
		label: documentTypeLabel(type),
		items: byType.get(type) ?? [],
	}))

	const untyped = byType.get(null)
	if (untyped?.length) {
		groups.push({ type: null, label: UNTYPED_DOCUMENT_LABEL, items: untyped })
	}

	return groups
}
