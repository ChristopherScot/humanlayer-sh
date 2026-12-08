import { rpiActionFromSkillTool } from '@humanlayer/schemas/effect/session/rpi-action'
import type { ConversationEvent } from '@humanlayer/ui/components/conversation-stream'

export function getLatestInvokedRpiPhase(
	events: ReadonlyArray<
		Pick<ConversationEvent, 'toolName' | 'parentToolUseId'> & { eventType: string; toolInputJson?: unknown }
	>,
): string | null {
	for (let index = events.length - 1; index >= 0; index--) {
		const event = events[index]
		if (event?.eventType !== 'tool_call' || event.parentToolUseId) continue
		const action = rpiActionFromSkillTool(event.toolName, event.toolInputJson)
		if (action) return action.label.title
	}

	return null
}
