import { REVIEW_DOCUMENT_TYPES } from '@humanlayer/schemas/effect/session/phase-catalog'
import z from 'zod/v4'

/** A review document was created, or someone commented. */
export const SlackAutomationEventTypeSchema = z.enum([...REVIEW_DOCUMENT_TYPES, 'comment'])

export const SlackAutomationSchema = z.object({
	id: z.string(),
	name: z.string(),
	channelId: z.string(),
	channelName: z.string().nullable(),
	channelIsPrivate: z.boolean(),
	eventTypes: z.array(SlackAutomationEventTypeSchema),
	ownerUserIds: z.array(z.string()).nullable(),
	enabled: z.boolean(),
})

export const SlackAutomationInputSchema = SlackAutomationSchema.omit({ id: true })
