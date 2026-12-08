export function isOutlineImplementationWorkflow(workflow: string | null | undefined) {
	return workflow === 'outline_only' || workflow === 'prd_tdd'
}

/** Forward actions for guided workflows. Iteration is a separate, same-phase action. */
export function expectedRpiNextAction(workflow: string, phase: string, worktreeTiming: string | null) {
	const outline = isOutlineImplementationWorkflow(workflow)
	switch (phase) {
		case 'research-questions':
			return 'create-research'
		case 'research':
			return workflow === 'prd_tdd' ? 'create-prd' : 'create-design-discussion'
		case 'design':
		case 'design-tdd':
			return 'create-structure-outline'
		case 'design-prd':
			return 'create-tdd'
		case 'structure':
			return (worktreeTiming ?? 'later') === 'later' ? 'setup-worktree' : 'implement-outline'
		case 'plan':
			return (worktreeTiming ?? 'later') === 'later' ? 'setup-worktree' : 'implement-plan'
		case 'worktree-setup':
			return outline ? 'implement-outline' : 'implement-plan'
		case 'implementation':
			return 'describe-pr'
		default:
			return null
	}
}

// The outline can discover an already checked-out worktree even when task setup was deferred.
export function rpiNextActions(workflow: string, phase: string, worktreeTiming: string | null) {
	const expected = expectedRpiNextAction(workflow, phase, worktreeTiming)
	if (!expected) return []
	if (phase === 'structure') {
		const valid = new Set([expected, 'implement-outline'])
		if (workflow === 'rpi') valid.add('create-plan')
		return [...valid]
	}
	if (phase === 'plan' && expected === 'setup-worktree') return [expected, 'implement-plan']
	return [expected]
}
