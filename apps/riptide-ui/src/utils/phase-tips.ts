import { rpiActionFromSkillTool } from '@humanlayer/schemas/effect/session/rpi-action'
import type { ConversationEvent } from '@humanlayer/ui/components/conversation-stream'

type InvocationEvent = Pick<ConversationEvent, 'toolName' | 'parentToolUseId'> & {
	eventType: string
	toolInputJson?: unknown
}

/** The RPI skill the session invoked most recently at the top level (not inside a subagent). */
function latestInvokedRpiAction(events: ReadonlyArray<InvocationEvent>) {
	for (let index = events.length - 1; index >= 0; index--) {
		const event = events[index]
		if (event?.eventType !== 'tool_call' || event.parentToolUseId) continue
		const action = rpiActionFromSkillTool(event.toolName, event.toolInputJson)
		if (action) return action
	}
	return null
}

/** The phase title (for example `research`) of the latest invoked RPI skill. */
export function getLatestInvokedRpiPhase(events: ReadonlyArray<InvocationEvent>): string | null {
	return latestInvokedRpiAction(events)?.label.title ?? null
}

/** The session label (for example `rpi:research`) of the latest invoked RPI skill. */
export function getLatestInvokedRpiLabel(events: ReadonlyArray<InvocationEvent>): string | null {
	return latestInvokedRpiAction(events)?.label.name ?? null
}

/** An event row as Electric syncs it, before the conversation stream maps it. */
type InvocationEventRow = {
	id: string
	created_at: bigint | number | string
	event_type: string
	tool_name?: string | null
	tool_input_json?: unknown
	parent_tool_use_id?: string | null
}

/** `getLatestInvokedRpiLabel` for raw synced rows, which arrive unordered and with snake_case fields. */
export function getLatestInvokedRpiLabelFromRows(rows: ReadonlyArray<InvocationEventRow>): string | null {
	return getLatestInvokedRpiLabel(
		rows
			.filter((row) => row.event_type === 'tool_call' && !row.parent_tool_use_id)
			.sort((a, b) => Number(a.created_at) - Number(b.created_at) || a.id.localeCompare(b.id))
			.map((row) => ({
				eventType: row.event_type,
				toolName: row.tool_name ?? undefined,
				toolInputJson:
					typeof row.tool_input_json === 'string' ? row.tool_input_json : JSON.stringify(row.tool_input_json),
				parentToolUseId: row.parent_tool_use_id ?? undefined,
			})),
	)
}
