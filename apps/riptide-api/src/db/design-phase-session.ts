import { DESIGN_PHASE_LABELS } from '@humanlayer/schemas/effect/session/phase-catalog'
import { type SQL, type SQLWrapper, sql } from 'drizzle-orm'

/** SQL condition: the session labels name a phase that writes a design document. */
export function hasDesignPhaseLabel(labels: SQLWrapper): SQL {
	const matches = DESIGN_PHASE_LABELS.map((name) => sql`${labels} @> ${JSON.stringify([{ name }])}::jsonb`)
	return sql`(${sql.join(matches, sql` OR `)})`
}
