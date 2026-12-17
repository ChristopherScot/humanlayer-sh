import { createFileRoute } from '@tanstack/react-router'
import z from 'zod/v4'

import { WiredLocalAgentSetup } from '@/components/onboarding/WiredLocalAgentSetup'
import { AgentSignInSettingsSection } from '@/components/settings/AgentSignInSettingsSection'
import { useMinimalistLayout } from '@/hooks/use-minimalist-layout'
import { selfHostedMacBuild } from '@/lib/config'
import { isTauri } from '@/lib/utils'

export const Route = createFileRoute('/settings/agent-sign-in')({
	validateSearch: z.object({ localSetup: z.boolean().optional() }),
	component: AgentSignInPage,
})

function AgentSignInPage() {
	const { localSetup } = Route.useSearch()
	const minimalist = useMinimalistLayout()
	return localSetup && selfHostedMacBuild && isTauri() ? (
		<WiredLocalAgentSetup taskTarget={minimalist ? '/' : '/sessions/draft'} />
	) : (
		<AgentSignInSettingsSection />
	)
}
