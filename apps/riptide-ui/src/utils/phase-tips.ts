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
